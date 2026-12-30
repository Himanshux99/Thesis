import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { audit, loadState, saveState, statuses, withCycle } from "@/modules/allocation/store";
import { close } from "@/modules/allocation/engine";
import { createUser } from "@/modules/auth/create-user";
import { remove } from "@/modules/files/storage";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { announce } from "@/modules/notifications/allocation";
import { isMentor } from "./roles";
import { hasDivision } from "@/modules/workflow/divisions";

// Everyone in the department, whichever batch they are in.
export const listUsers = ({ scope }: Viewer) =>
  db.user.findMany({
    where: { departmentId: scope.departmentId },
    select: { id: true, name: true, email: true, role: true, isMentor: true, disabledAt: true, rollNumber: true, branch: true, division: true, cycleId: true, published: { select: { cycleId: true } }, past: { select: { cycleId: true } } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });

// One person as their edit page shows them, and the batches they could be in.
export async function getUser({ scope }: Viewer, id: string) {
  const { departmentId, cycleId } = scope;
  const [user, batches] = await Promise.all([
    db.user.findFirst({
      where: { id, departmentId },
      select: { id: true, name: true, email: true, role: true, isMentor: true, disabledAt: true, rollNumber: true, branch: true, division: true, cycleId: true, published: { select: { cycleId: true } }, expertise: { where: { cycleId }, select: { id: true } } },
    }),
    db.cycle.findMany({ where: { departmentId }, select: { id: true, name: true, active: true, divisions: true, allocationStartedAt: true }, orderBy: [{ active: "desc" }, { name: "asc" }] }),
  ]);
  return user && { user, batches };
}

type Details = { branch: string; division: string; rollNumber: string };

// A student's branch, division and roll number in their current batch.
async function saveDetails({ user, scope }: Viewer, userId: string, data: Details) {
  const { departmentId } = scope;
  const division = data.division.toUpperCase();
  const { branch } = data;
  // Checked against the student's own batch, not the one on screen.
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

// The mentor joins the batch on screen, unless its mentors are already fixed.
export async function createMentor({ user, scope }: Viewer, data: { name: string; email: string; password: string }) {
  try {
    const mentor = await createUser({ ...data, role: "mentor", departmentId: scope.departmentId });
    await withCycle(scope.cycleId, async (tx, cycle) => {
      if (!cycle.allocationStartedAt) await tx.cycleMentor.create({ data: { cycleId: cycle.id, mentorId: mentor.id } });
      await audit(tx, cycle.id, user.id, "user.mentorCreated", { userId: mentor.id });
    });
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

export type Account = {
  name: string;
  email: string;
  role: "student" | "mentor" | "super_admin";
  cycleId?: string; // these four are for students
  branch?: string;
  division?: string;
  rollNumber?: string;
};

// Name, email, role, batch and class together, since each depends on the others.
export async function saveAccount(viewer: Viewer, userId: string, data: Account) {
  const { user, scope } = viewer;
  const { departmentId } = scope;
  const target = await findUser(viewer, userId);
  const { name, email, role } = data;
  const newRole = role !== target.role;
  if (newRole && userId === user.id) throw new HttpError(409, "You cannot change your own role");
  const division = data.division?.toUpperCase();
  const rollNumber = data.rollNumber?.toUpperCase();
  const { cycleId, branch } = data;
  if (role === "student" && !(cycleId && branch && division && rollNumber)) throw new HttpError(400, "Choose a batch, branch, division and roll number");

  try {
    await db.$transaction(async (tx) => {
      // Invites are kept by email: ones sent to an address they leave must not reach whoever gets it next.
      if (email !== target.email) await tx.teamInvite.deleteMany({ where: { email: target.email } });

      if (role === "student") {
        const cycle = await tx.cycle.findFirst({ where: { id: cycleId, departmentId } });
        if (!cycle) throw new HttpError(404, "Batch not found");
        const moved = !newRole && cycleId !== target.cycleId;
        // What is unchanged is left alone, even if the batch no longer offers it.
        if ((newRole || moved || branch !== target.branch || division !== target.division) && !hasDivision(cycle, branch!, division!)) {
          throw new HttpError(400, "Choose a branch and division from the list");
        }
        if ((newRole || moved) && !cycle.active) throw new HttpError(409, "Reopen that batch first");
        if (moved) {
          if (target.cycleId) {
            if (await tx.teamMember.count({ where: { userId, cycleId: target.cycleId } })) {
              throw new HttpError(409, "They are in a team in their current batch, so they cannot be moved");
            }
            await tx.teamInvite.deleteMany({ where: { email, team: { cycleId: target.cycleId } } });
          }
          // Moving back into an earlier batch makes it current, so its old snapshot goes.
          await tx.pastEnrollment.deleteMany({ where: { userId, cycleId } });
        }
        if (newRole) {
          if (await tx.cycleMentor.count({ where: { mentorId: userId } })) throw new HttpError(409, "Take them out of every batch first");
          const history = [
            await tx.allocationRequest.count({ where: { mentorId: userId } }),
            await tx.mentorPreference.count({ where: { mentorId: userId } }),
            await tx.topicEvent.count({ where: { actorId: userId } }),
            await tx.message.count({ where: { senderId: userId } }),
          ];
          if (history.some(Boolean)) throw new HttpError(409, "They have mentoring or discussion history, so they cannot become a student");
        }
      } else if (newRole && target.role === "student") {
        const history = [
          await tx.teamMember.count({ where: { userId } }),
          await tx.pastEnrollment.count({ where: { userId } }),
          await tx.contribution.count({ where: { userId } }),
          await tx.mark.count({ where: { userId } }),
        ];
        if (history.some(Boolean)) throw new HttpError(409, "They have a team, an earlier batch or marks, so they stay a student");
        await tx.teamInvite.deleteMany({ where: { email } });
      }

      await tx.user.update({
        where: { id: userId },
        data: {
          name,
          email,
          role,
          // An admin who was a mentor keeps their teams and batches.
          ...(newRole && { isMentor: role === "super_admin" && target.role === "mentor" }),
          ...(role === "student"
            ? { cycleId, branch, division, rollNumber }
            : newRole && { cycleId: null, branch: null, division: null, rollNumber: null }),
          ...(newRole && role === "student" && { expertise: { set: [] } }),
        },
      });
      // Their pages and permissions change, so they log in again.
      if (newRole) await tx.session.deleteMany({ where: { userId } });
      await audit(tx, scope.cycleId, user.id, "user.account", {
        userId,
        before: { name: target.name, email: target.email, role: target.role, cycleId: target.cycleId, branch: target.branch, division: target.division, rollNumber: target.rollNumber },
        after: { ...data, division: division ?? null, rollNumber: rollNumber ?? null },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "That email, or that roll number in the batch, is already used");
    throw error;
  }
}

// Which open batches can rank this mentor. A batch that started allocating keeps its mentors.
export async function setMentorBatches(viewer: Viewer, userId: string, cycleIds: string[]) {
  const { user, scope } = viewer;
  const target = await findUser(viewer, userId);
  if (!isMentor(target)) throw new HttpError(409, "Only mentors belong to batches this way");
  await db.$transaction(async (tx) => {
    const open = await tx.cycle.findMany({ where: { departmentId: scope.departmentId, active: true }, select: { id: true, mentors: { where: { mentorId: userId } } } });
    if (cycleIds.some((id) => !open.some((c) => c.id === id))) throw new HttpError(404, "Batch not found");
    for (const { id: cycleId, mentors } of open) {
      const wanted = cycleIds.includes(cycleId);
      if (wanted === mentors.length > 0) continue;
      // Locks the batch, so allocation cannot start in between.
      const cycle = await tx.cycle.update({ where: { id: cycleId }, data: { updatedAt: new Date() } });
      if (cycle.allocationStartedAt) throw new HttpError(409, `Allocation has started in ${cycle.name}, so its mentors are fixed`);
      if (wanted) await tx.cycleMentor.create({ data: { cycleId, mentorId: userId } });
      else await tx.cycleMentor.delete({ where: { cycleId_mentorId: { cycleId, mentorId: userId } } });
      await audit(tx, cycleId, user.id, wanted ? "user.addedToBatch" : "user.removedFromBatch", { userId });
    }
  });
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
