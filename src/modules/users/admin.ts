import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { audit, loadState, saveState, statuses, withCycle } from "@/modules/allocation/store";
import { close } from "@/modules/allocation/engine";
import { createUser } from "@/modules/auth/create-user";
import { remove } from "@/modules/files/storage";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { announce } from "@/modules/notifications/allocation";
import { asOf, pastIn } from "./history";
import { isMentor } from "./roles";
import { hasDivision } from "@/modules/workflow/divisions";

export async function listUsers({ scope }: Viewer) {
  const { departmentId, cycleId } = scope;
  const users = await db.user.findMany({
    where: { departmentId, OR: [{ role: { not: "student" } }, { cycleId }, { past: { some: { cycleId } } }] },
    select: { id: true, name: true, email: true, role: true, isMentor: true, disabledAt: true, rollNumber: true, branch: true, division: true, cycleId: true, past: pastIn(cycleId), expertise: { where: { cycleId }, select: { id: true, name: true } } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
  return users.map(asOf);
}

type Details = { branch: string; division: string; rollNumber: string };

// A student's branch, division and roll number in their current batch.
export async function saveDetails({ user, scope }: Viewer, userId: string, data: Details) {
  const { departmentId } = scope;
  const division = data.division.toUpperCase();
  const { branch } = data;
  // Checked against the student's own batch, not the one on the admin's screen.
  const student = await db.user.findFirst({ where: { id: userId, departmentId, role: "student" }, select: { cycle: { select: { divisions: true } } } });
  if (!student) throw new HttpError(404, "Student not found");
  if (!hasDivision(student.cycle, branch, division)) throw new HttpError(400, "Choose a branch and division from the list");
  try {
    const { count } = await db.user.updateMany({
      where: { id: userId, departmentId, role: "student" },
      data: { branch, division, rollNumber: data.rollNumber.toUpperCase() },
    });
    if (!count) throw new HttpError(404, "Student not found");
    await audit(db, scope.cycleId, user.id, "user.details", { userId, branch, division, rollNumber: data.rollNumber.toUpperCase() });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "That roll number is already used in this batch");
    throw error;
  }
}

// Students fix their own only after a promotion; before that it is what they signed up with.
export async function saveOwnDetails(viewer: Viewer, data: Details) {
  const userId = viewer.user.id;
  if (!(await db.pastEnrollment.count({ where: { userId } }))) throw new HttpError(409, "Ask the admin to change these");
  await saveDetails(viewer, userId, data);
}

const openCycles = (departmentId: string) => db.cycle.findMany({ where: { departmentId, active: true }, select: { id: true } });

async function findUser({ scope }: Viewer, id: string) {
  const user = await db.user.findFirst({ where: { id, departmentId: scope.departmentId } });
  if (!user) throw new HttpError(404, "User not found");
  return user;
}

export async function createMentor({ user, scope }: Viewer, data: { name: string; email: string; password: string }) {
  try {
    const mentor = await createUser({ ...data, role: "mentor", departmentId: scope.departmentId });
    await audit(db, scope.cycleId, user.id, "user.mentorCreated", { userId: mentor.id });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "That email already has an account");
    throw error;
  }
}

export async function setDisabled(viewer: Viewer, userId: string, disabled: boolean) {
  const { user, scope } = viewer;
  if (userId === user.id) throw new HttpError(409, "You cannot disable yourself");
  const target = await findUser(viewer, userId);
  await db.user.update({ where: { id: userId }, data: { disabledAt: disabled ? new Date() : null } });
  if (disabled) await db.session.deleteMany({ where: { userId } });
  await audit(db, scope.cycleId, user.id, disabled ? "user.disabled" : "user.enabled", { userId });
  // Teams waiting on this mentor move to their next choice now, not at the deadline.
  if (!disabled || !isMentor(target)) return;
  for (const { id: cycleId } of await openCycles(scope.departmentId)) {
    const moved = await withCycle(cycleId, async (tx, cycle) => {
      if (!cycle.allocationStartedAt) return [];
      const state = await loadState(tx, cycle);
      const before = statuses(state);
      const now = new Date();
      for (const request of state.requests.filter((r) => r.mentorId === userId && r.status === "pending")) {
        close(state, request, "rejected", now);
      }
      return saveState(tx, { ...scope, cycleId }, state, before, user.id);
    });
    await announce(moved);
  }
}

export async function saveProfile(viewer: Viewer, userId: string, data: { name: string; email: string }) {
  const target = await findUser(viewer, userId);
  try {
    await db.$transaction([
      db.user.update({ where: { id: userId }, data }),
      // Invites are kept by email: ones sent to the old address must not reach whoever gets it next.
      db.teamInvite.deleteMany({ where: { email: target.email === data.email ? "" : target.email } }),
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "That email already has an account");
    throw error;
  }
  await audit(db, viewer.scope.cycleId, viewer.user.id, "user.profile", { userId, ...data });
}

// Permanent. Their teams stay; a team left with nobody goes too.
export async function deleteUser(viewer: Viewer, userId: string) {
  const { user, scope } = viewer;
  if (userId === user.id) throw new HttpError(409, "You cannot delete yourself");
  const target = await findUser(viewer, userId);
  // Ends their sessions and moves teams waiting on a mentor to their next choice.
  await setDisabled(viewer, userId, true);
  const keys = await db.$transaction(async (tx) => {
    const memberships = await tx.teamMember.findMany({ where: { userId }, select: { teamId: true } });
    await tx.teamMember.deleteMany({ where: { userId } });
    const files = await tx.upload.findMany({ where: { contribution: { userId } }, select: { key: true } });
    await tx.contribution.deleteMany({ where: { userId } });
    await tx.mark.deleteMany({ where: { userId } });
    for (const { teamId } of memberships) {
      const next = await tx.teamMember.findFirst({ where: { teamId }, orderBy: { userId: "asc" } });
      if (!next) {
        files.push(...(await tx.upload.findMany({ where: { teamId }, select: { key: true } })));
        await tx.team.delete({ where: { id: teamId } });
      } else await tx.team.updateMany({ where: { id: teamId, leaderId: userId }, data: { leaderId: next.userId } });
    }
    await tx.allocationRequest.deleteMany({ where: { mentorId: userId } });
    await tx.cycleMentor.deleteMany({ where: { mentorId: userId } });
    await tx.topicEvent.deleteMany({ where: { actorId: userId } });
    await tx.message.deleteMany({ where: { senderId: userId } });
    await tx.teamInvite.deleteMany({ where: { email: target.email } });
    await tx.user.delete({ where: { id: userId } });
    await audit(tx, scope.cycleId, user.id, "user.deleted", { userId, name: target.name, email: target.email });
    return [...new Set(files.map((f) => f.key))];
  });
  // The account is already gone, so a storage failure only leaves an unreachable file behind.
  await Promise.allSettled(keys.map(remove));
}

export async function resetPassword(viewer: Viewer, userId: string, password: string) {
  await findUser(viewer, userId);
  const ctx = await auth.$context;
  const { count } = await db.account.updateMany({
    where: { userId, providerId: "credential" },
    data: { password: await ctx.password.hash(password) },
  });
  if (!count) throw new HttpError(409, "This account has no password");
  if (userId !== viewer.user.id) await db.session.deleteMany({ where: { userId } });
  await audit(db, viewer.scope.cycleId, viewer.user.id, "user.passwordReset", { userId });
}

export async function setExpertise(viewer: Viewer, userId: string, domainIds: string[]) {
  const target = await findUser(viewer, userId);
  if (!isMentor(target)) throw new HttpError(409, "Only mentors have expertise");
  const ids = [...new Set(domainIds)];
  const { cycleId } = viewer.scope;
  const known = await db.domain.count({ where: { id: { in: ids }, cycleId } });
  if (known !== ids.length) throw new HttpError(404, "Domain not found");
  // Other batches' expertise stays.
  const others = await db.domain.findMany({ where: { cycleId: { not: cycleId }, mentors: { some: { id: userId } } }, select: { id: true } });
  await db.user.update({ where: { id: userId }, data: { expertise: { set: [...others, ...ids.map((id) => ({ id }))] } } });
  await audit(db, viewer.scope.cycleId, viewer.user.id, "user.expertise", { userId, domainIds: ids });
}

export async function setAlsoMentor(viewer: Viewer, userId: string, value: boolean) {
  const target = await findUser(viewer, userId);
  if (target.role !== "super_admin") throw new HttpError(409, "Only admins can be given mentoring as well");
  if (!value) {
    const cycleId = { in: (await openCycles(viewer.scope.departmentId)).map((c) => c.id) };
    const published = await db.cycleMentor.count({ where: { cycleId, mentorId: userId } });
    const teams = await db.allocationRequest.count({ where: { cycleId, mentorId: userId, status: { in: ["pending", "accepted"] } } });
    if (published || teams) throw new HttpError(409, "This admin is published or has teams in an open batch");
  }
  await db.user.update({ where: { id: userId }, data: { isMentor: value } });
  await audit(db, viewer.scope.cycleId, viewer.user.id, "user.alsoMentor", { userId, value });
}
