import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { studentRequests } from "@/modules/allocation/engine";
import { audit, withCycle } from "@/modules/allocation/store";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { notify, notifyTeam } from "@/modules/notifications";
import { sendEmail } from "@/modules/notifications/send";
import { membersAsOf, pastIn } from "@/modules/users/history";
import { newCode, nextGroupId } from "./group";

const MAX_MEMBERS = 4;
const MIN_MEMBERS = 3;

// After the formation deadline teams are fixed by the admin, not by students.
export const formationClosed = (cycle: { formationDeadline: Date | null }) =>
  !!cycle.formationDeadline && cycle.formationDeadline < new Date();

async function assertFormationOpen(cycleId: string, tx: Prisma.TransactionClient = db) {
  if (formationClosed(await tx.cycle.findUniqueOrThrow({ where: { id: cycleId } }))) {
    throw new HttpError(409, "The team formation deadline has passed");
  }
}

export const needsApproval = (team: { members: unknown[]; approvedAt: Date | null }) =>
  team.members.length < MIN_MEMBERS && !team.approvedAt;

export async function findTeam({ user, scope }: Viewer) {
  const team = await db.team.findFirst({
    where: { ...scope, members: { some: { userId: user.id } } },
    include: {
      members: { include: { user: { select: { id: true, name: true, email: true, branch: true, division: true, rollNumber: true, past: pastIn(scope.cycleId) } } } },
      requests: { include: { mentor: { select: { name: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      preferences: { orderBy: { rank: "asc" } },
      invites: { orderBy: { email: "asc" } },
      domains: { orderBy: { name: "asc" } },
      cycle: { select: { active: true, resultsHeldSince: true } },
    },
  });
  return team && { ...team, members: membersAsOf(team.members), requests: studentRequests(team.cycle, team.requests) };
}

const alreadyInTeam = () => new HttpError(409, "You are already in a team");

export async function createTeam(viewer: Viewer) {
  const { user, scope } = viewer;
  await assertFormationOpen(scope.cycleId);
  // A unique violation is a code collision or a second team; the next pass tells which.
  for (let attempt = 0; attempt < 5; attempt++) {
    if (await findTeam(viewer)) throw alreadyInTeam();
    try {
      const team = await db.team.create({
        data: { ...scope, code: newCode(), leaderId: user.id, members: { create: { userId: user.id, ...scope } } },
        select: { id: true, code: true },
      });
      await db.teamInvite.deleteMany({ where: { email: user.email, team: scope } });
      return team;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new Error("Could not generate a unique team code");
}

// Runs a change on a team that must still be unlocked. The update locks the row, so changes queue up.
async function whileUnlocked<T>(teamId: string, run: (tx: Prisma.TransactionClient) => Promise<T>) {
  return db.$transaction(async (tx) => {
    const { count } = await tx.team.updateMany({ where: { id: teamId, lockedAt: null }, data: { updatedAt: new Date() } });
    if (!count) throw new HttpError(409, "This team is locked");
    const { cycleId } = await tx.team.findUniqueOrThrow({ where: { id: teamId } });
    await assertFormationOpen(cycleId, tx);
    return run(tx);
  });
}

async function addMember(viewer: Viewer, teamId: string) {
  const { user, scope } = viewer;
  try {
    await whileUnlocked(teamId, async (tx) => {
      if ((await tx.teamMember.count({ where: { teamId } })) >= MAX_MEMBERS) throw new HttpError(409, "This team is full");
      await tx.teamMember.create({ data: { teamId, userId: user.id, ...scope } });
      await tx.teamInvite.deleteMany({ where: { email: user.email, team: scope } });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw alreadyInTeam();
    throw error;
  }
  await joined(viewer, teamId);
}

export async function joinTeam(viewer: Viewer, code: string) {
  const team = await db.team.findFirst({ where: { ...viewer.scope, code: code.trim().toUpperCase() } });
  if (!team) throw new HttpError(404, "No team has that code");
  await addMember(viewer, team.id);
}

const joined = (viewer: Viewer, teamId: string) =>
  notifyTeam(teamId, `${viewer.user.name} joined your team`, {}, viewer.user.id);

export async function getLedTeam(viewer: Viewer) {
  const team = await findTeam(viewer);
  if (!team) throw new HttpError(404, "You are not in a team");
  if (team.leaderId !== viewer.user.id) throw new HttpError(403, "Only the team leader can do this");
  return team;
}

export async function lockTeam(viewer: Viewer) {
  const team = await getLedTeam(viewer);
  await withCycle(viewer.scope.cycleId, async (tx, cycle) => {
    if (formationClosed(cycle)) throw new HttpError(409, "The team formation deadline has passed. The admin must approve your team");
    // Locks the row first, so a domain change or a leave cannot slip in between the check and the lock.
    const { count } = await tx.team.updateMany({ where: { id: team.id, lockedAt: null }, data: { lockedAt: new Date() } });
    if (!count) throw new HttpError(409, "The team is already locked");
    const chosen = await tx.domain.count({ where: { teams: { some: { id: team.id } } } });
    if (chosen < cycle.minDomains) throw new HttpError(409, `Choose at least ${cycle.minDomains} domains first`);
    await tx.team.update({ where: { id: team.id }, data: { groupId: await nextGroupId(tx, cycle) } });
    await tx.teamInvite.deleteMany({ where: { teamId: team.id } });
    await audit(tx, cycle.id, viewer.user.id, "team.locked", { teamId: team.id });
  });
  await notifyTeam(team.id, "Your team is locked", { email: true });
}

// The leader picks from the admin's list until lock. A team the admin locked without any may choose once.
export async function saveDomains(viewer: Viewer, domainIds: string[]) {
  const team = await getLedTeam(viewer);
  const ids = [...new Set(domainIds)];
  await db.$transaction(async (tx) => {
    await tx.team.update({ where: { id: team.id }, data: { updatedAt: new Date() } });
    const now = await tx.team.findUniqueOrThrow({ where: { id: team.id }, include: { domains: true } });
    if (now.lockedAt && now.domains.length) throw new HttpError(409, "This team is locked");
    // A locked team chooses once, so that choice must be complete.
    const { minDomains } = await tx.cycle.findUniqueOrThrow({ where: { id: now.cycleId } });
    if (now.lockedAt && ids.length < minDomains) throw new HttpError(409, `Choose at least ${minDomains} domains`);
    // A domain deactivated after the team chose it may stay chosen.
    const usable = { OR: [{ active: true }, { id: { in: now.domains.map((d) => d.id) } }] };
    const known = await tx.domain.count({ where: { id: { in: ids }, cycleId: now.cycleId, ...usable } });
    if (known !== ids.length) throw new HttpError(404, "Domain not found");
    await tx.team.update({ where: { id: team.id }, data: { domains: { set: ids.map((id) => ({ id })) } } });
  });
}

export async function leaveTeam(viewer: Viewer) {
  const team = await findTeam(viewer);
  if (!team) throw new HttpError(404, "You are not in a team");
  await whileUnlocked(team.id, async (tx) => {
    const { leaderId } = await tx.team.findUniqueOrThrow({ where: { id: team.id } });
    if (leaderId === viewer.user.id) throw new HttpError(409, "Make someone else leader first, or delete the team");
    await tx.teamMember.deleteMany({ where: { teamId: team.id, userId: viewer.user.id } });
  });
}

export async function removeMember(viewer: Viewer, userId: string) {
  const team = await getLedTeam(viewer);
  if (userId === viewer.user.id) throw new HttpError(409, "You cannot remove yourself");
  await whileUnlocked(team.id, async (tx) => {
    const { count } = await tx.teamMember.deleteMany({ where: { teamId: team.id, userId } });
    if (!count) throw new HttpError(404, "That student is not in your team");
  });
}

export async function changeLeader(viewer: Viewer, userId: string) {
  const team = await getLedTeam(viewer);
  await whileUnlocked(team.id, async (tx) => {
    if (!(await tx.teamMember.count({ where: { teamId: team.id, userId } }))) {
      throw new HttpError(404, "That student is not in your team");
    }
    await tx.team.update({ where: { id: team.id }, data: { leaderId: userId } });
  });
}

export async function deleteTeam(viewer: Viewer) {
  const team = await getLedTeam(viewer);
  await whileUnlocked(team.id, (tx) => tx.team.delete({ where: { id: team.id } }));
}

// Other students of the leader's batch by name, email or roll number, saying who already has a team.
export async function searchStudents(viewer: Viewer, query: string, more = false) {
  await getLedTeam(viewer);
  const { scope } = viewer;
  const contains = { contains: query.trim(), mode: "insensitive" as const };
  const students = await db.user.findMany({
    where: {
      id: { not: viewer.user.id },
      role: "student",
      departmentId: scope.departmentId,
      cycleId: scope.cycleId,
      disabledAt: null,
      OR: [{ name: contains }, { email: contains }, { rollNumber: contains }],
    },
    select: { name: true, email: true, rollNumber: true, memberships: { where: { cycleId: scope.cycleId }, select: { teamId: true } } },
    orderBy: { name: "asc" },
    take: more ? 10 : 5,
  });
  return students.map(({ memberships, ...student }) => ({ ...student, inTeam: memberships.length > 0 }));
}

export async function invite(viewer: Viewer, email: string) {
  const team = await getLedTeam(viewer);
  const address = email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email: address }, include: { memberships: true } });
  if (existing) {
    if (existing.role !== "student" || existing.cycleId !== viewer.scope.cycleId) {
      throw new HttpError(409, "Only students of your department and cycle can be invited");
    }
    if (existing.memberships.some((m) => m.cycleId === viewer.scope.cycleId)) {
      throw new HttpError(409, "That student is already in a team");
    }
  }
  try {
    await whileUnlocked(team.id, async (tx) => {
      if ((await tx.teamMember.count({ where: { teamId: team.id } })) >= MAX_MEMBERS) throw new HttpError(409, "Your team is full");
      await tx.teamInvite.create({ data: { teamId: team.id, email: address } });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "Already invited");
    throw error;
  }
  if (existing) await notify([existing.id], `You are invited to team ${team.code}`, { link: "/student", email: true });
  else await sendEmail(address, `You are invited to team ${team.code} on Project Hub`).catch(console.error);
}

export const listInvites = ({ user, scope }: Viewer) =>
  db.teamInvite.findMany({
    where: { email: user.email, team: { ...scope, lockedAt: null } },
    include: { team: { include: { members: { include: { user: { select: { name: true } } } } } } },
    orderBy: { createdAt: "asc" },
  });

// The invited student accepts or declines; the team leader cancels.
export async function answerInvite(viewer: Viewer, inviteId: string, action: "accept" | "decline" | "cancel") {
  const found = await db.teamInvite.findFirst({ where: { id: inviteId, team: viewer.scope }, include: { team: true } });
  const allowed = action === "cancel" ? found?.team.leaderId === viewer.user.id : found?.email === viewer.user.email;
  if (!found || !allowed) throw new HttpError(404, "Invite not found");
  if (action === "accept") await addMember(viewer, found.teamId);
  else await db.teamInvite.deleteMany({ where: { id: inviteId } });
}
