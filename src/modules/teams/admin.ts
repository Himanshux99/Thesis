import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { withCycle } from "@/modules/allocation/store";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { notifyAll } from "@/modules/notifications";
import { asOf, pastIn } from "@/modules/users/history";
import { classOf } from "@/modules/workflow/divisions";
import { newCode, nextGroupIds } from "./group";

// Students of this batch who are in no team, including those since promoted out of it.
export async function listUnteamed({ scope, readOnly }: Viewer, division?: string) {
  const students = await db.user.findMany({
    where: {
      role: "student",
      departmentId: scope.departmentId,
      disabledAt: null,
      memberships: { none: { cycleId: scope.cycleId } },
      // An open batch lists only those who can still be put in a team.
      ...(readOnly ? { OR: [{ cycleId: scope.cycleId }, { past: { some: { cycleId: scope.cycleId } } }] } : { cycleId: scope.cycleId }),
    },
    select: { id: true, name: true, email: true, branch: true, division: true, rollNumber: true, past: pastIn(scope.cycleId) },
    orderBy: [{ branch: "asc" }, { division: "asc" }, { rollNumber: "asc" }, { name: "asc" }],
  });
  return students
    .map(asOf)
    .filter((s) => !division || classOf(s) === division)
    .map(({ id, name, email, branch, division, rollNumber }) => ({ id, name, email, branch, division, rollNumber }));
}

// Teams the admin made, by hand or at random: all or nothing, already locked and approved.
export async function createTeams(viewer: Viewer, groups: string[][]) {
  const { user, scope } = viewer;
  const ids = groups.flat();
  if (new Set(ids).size !== ids.length) throw new HttpError(400, "A student is listed twice");
  const created = await withCycle(scope.cycleId, async (tx, cycle) => {
    const free = await tx.user.count({
      where: {
        id: { in: ids },
        role: "student",
        cycleId: scope.cycleId,
        disabledAt: null,
        memberships: { none: { cycleId: scope.cycleId } },
      },
    });
    if (free !== ids.length) throw new HttpError(409, "Someone here is no longer free. Look at the list again");
    // Whole batches, not a query per team: a department's leftovers must fit in one transaction.
    const now = new Date();
    const groupIds = await nextGroupIds(tx, cycle, groups.length);
    const teams = groups.map((members, i) => ({ id: randomUUID(), groupId: groupIds[i], members }));
    await tx.team.createMany({
      data: teams.map(({ id, groupId, members }) => ({
        ...scope,
        id,
        groupId,
        code: newCode(),
        leaderId: members[0],
        lockedAt: now,
        approvedAt: now,
      })),
    });
    await tx.teamMember.createMany({ data: teams.flatMap((t) => t.members.map((userId) => ({ teamId: t.id, userId, ...scope }))) });
    await tx.auditLog.createMany({
      data: teams.map((t) => ({ cycleId: cycle.id, actorId: user.id, action: "team.createdByAdmin", data: { teamId: t.id, members: t.members } })),
    });
    const placed = await tx.user.findMany({ where: { id: { in: ids } }, select: { email: true } });
    await tx.teamInvite.deleteMany({ where: { team: scope, email: { in: placed.map((u) => u.email) } } });
    return teams;
  });
  await notifyAll(
    created.map((team) => ({ teamId: team.id, text: `The admin placed you in team ${team.groupId}`, link: "/student", email: true })),
  );
}
