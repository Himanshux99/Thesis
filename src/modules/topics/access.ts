import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { studentRequests } from "@/modules/allocation/engine";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { notify } from "@/modules/notifications";
import { isMentor } from "@/modules/users/roles";

// The one check behind every topic, file and chat route: a member of this team, the mentor who accepted it,
// or the department's admin, who can act as any team's mentor.
export async function teamAccess({ user, scope }: Viewer, teamId: string, tx: Prisma.TransactionClient = db) {
  // A mentor keeps reading teams from earlier cycles; a student has only their own cycle's.
  const mine = isMentor(user) ? { requests: { some: { status: "accepted" as const, mentorId: user.id } } } : null;
  const member = user.role === "student" ? { members: { some: { userId: user.id } } } : null;
  const where = user.role === "super_admin" ? {} : (mine ?? (member && { ...member, cycleId: scope.cycleId }));
  const team =
    where &&
    (await tx.team.findFirst({
      where: { id: teamId, departmentId: scope.departmentId, ...where },
      include: {
        cycle: { select: { active: true, resultsHeldSince: true } },
        requests: { where: { status: "accepted" }, include: { mentor: { select: { name: true } } } },
      },
    }));
  if (!team) throw new HttpError(404, "Team not found");
  if (user.role === "student") team.requests = studentRequests(team.cycle, team.requests);
  if (!team.requests.length) throw new HttpError(409, "Your team has no mentor yet");
  return team;
}

export type AccessTeam = Awaited<ReturnType<typeof teamAccess>>;

// Runs one change on a team at a time, so limits and "one approved topic" hold under concurrent requests.
export function assertCurrent(team: AccessTeam) {
  if (!team.cycle.active) throw new HttpError(409, "This batch is closed");
}

export const withTeam = <T>(viewer: Viewer, teamId: string, run: (tx: Prisma.TransactionClient, team: AccessTeam) => Promise<T>) =>
  db.$transaction(async (tx) => {
    await tx.team.updateMany({ where: { id: teamId, departmentId: viewer.scope.departmentId }, data: { updatedAt: new Date() } });
    const team = await teamAccess(viewer, teamId, tx);
    assertCurrent(team);
    return run(tx, team);
  });

// Tells the mentor that a topic is waiting for them. Call after the change has committed.
export async function tellMentor(teamId: string, what: string) {
  const team = await db.team.findUnique({
    where: { id: teamId },
    select: { code: true, requests: { where: { status: "accepted" }, select: { mentorId: true } } },
  });
  if (!team) return;
  await notify(team.requests.map((r) => r.mentorId), `Team ${team.code} ${what}`, { link: `/mentor/teams/${teamId}`, push: true });
}
