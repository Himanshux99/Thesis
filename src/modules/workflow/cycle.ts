import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fromInput } from "@/lib/time";
import { audit, withCycle } from "@/modules/allocation/store";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { markingOf, type Category } from "@/modules/reviews/marking";
import { divisionsOf, type Divisions } from "./divisions";

export const listCycles = ({ scope }: Viewer) =>
  db.cycle.findMany({ where: { departmentId: scope.departmentId }, orderBy: { name: "desc" } });

export const listDomains = ({ scope }: Viewer) =>
  db.domain.findMany({ where: { cycleId: scope.cycleId }, include: { _count: { select: { teams: true } } }, orderBy: { name: "asc" } });

export const getDivisions = async ({ scope }: Viewer) =>
  divisionsOf(await db.cycle.findFirst({ where: { id: scope.cycleId, departmentId: scope.departmentId }, select: { divisions: true } }));

export async function saveDivisions({ user, scope }: Viewer, divisions: Divisions) {
  await withCycle(scope.cycleId, async (tx, cycle) => {
    await tx.cycle.update({ where: { id: cycle.id }, data: { divisions } });
    await audit(tx, cycle.id, user.id, "divisions.saved", { before: divisionsOf(cycle), after: divisions });
  });
}

// Starts another batch beside the open ones, with the settings of the one on screen.
export async function createCycle({ user, scope }: Viewer, name: string) {
  const { departmentId } = scope;
  try {
    await db.$transaction(async (tx) => {
      const last = await tx.cycle.findFirst({
        where: { id: scope.cycleId, departmentId },
        include: { domains: { include: { mentors: { select: { id: true } } } } },
      });
      const cycle = await tx.cycle.create({
        data: {
          departmentId,
          name,
          mentorsToRank: last?.mentorsToRank,
          mentorCapacity: last?.mentorCapacity,
          minDomains: last?.minDomains,
          marking: (last?.marking as Prisma.InputJsonValue | null) ?? undefined,
          divisions: (last?.divisions as Prisma.InputJsonValue | null) ?? undefined,
          domains: { create: last?.domains.map((d) => ({ name: d.name, active: d.active, mentors: { connect: d.mentors } })) },
        },
      });
      await audit(tx, cycle.id, user.id, "cycle.created", { name, copiedFrom: last?.name ?? null });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "A batch with that name already exists");
    throw error;
  }
}

export async function setCycleActive({ user, scope }: Viewer, cycleId: string, active: boolean) {
  const { departmentId } = scope;
  await db.$transaction(async (tx) => {
    const cycle = await tx.cycle.findFirst({ where: { id: cycleId, departmentId } });
    if (!cycle) throw new HttpError(404, "Batch not found");
    await tx.cycle.update({ where: { id: cycleId }, data: { active } });
    await audit(tx, cycleId, user.id, active ? "cycle.reopened" : "cycle.closed", { name: cycle.name });
  });
}

// Moves every student of one batch into another and closes the first. Its teams and marks stay as they are.
export async function promote({ user, scope }: Viewer, from: string, to: string) {
  const { departmentId } = scope;
  if (from === to) throw new HttpError(400, "Choose two different batches");
  try {
    await db.$transaction(async (tx) => {
      const found = await tx.cycle.findMany({ where: { id: { in: [from, to] }, departmentId } });
      const source = found.find((c) => c.id === from);
      const target = found.find((c) => c.id === to);
      if (!source || !target) throw new HttpError(404, "Batch not found");
      if (!target.active) throw new HttpError(409, "Reopen the batch you are promoting into first");
      // Also locks the row, so nothing changes in the batch while its students move.
      await tx.cycle.update({ where: { id: from }, data: { active: false, updatedAt: new Date() } });
      const where = { cycleId: from, role: "student" as const };
      const students = await tx.user.findMany({ where, select: { id: true, branch: true, division: true, rollNumber: true } });
      if (!students.length) throw new HttpError(409, "That batch has no students to promote");
      const ids = students.map((s) => s.id);
      // Promoting someone back makes that batch current again, so its old snapshot goes.
      await tx.pastEnrollment.deleteMany({ where: { userId: { in: ids }, cycleId: { in: [from, to] } } });
      await tx.pastEnrollment.createMany({
        data: students.map(({ id, ...details }) => ({ userId: id, cycleId: from, ...details })),
      });
      await tx.user.updateMany({ where, data: { cycleId: to } });
      await audit(tx, from, user.id, "cycle.promoted", { to: target.name, students: ids.length });
      await audit(tx, to, user.id, "cycle.received", { from: source.name, students: ids.length });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "A roll number is already used in that batch, so nobody was moved");
    }
    throw error;
  }
}

export async function saveCycleSettings({ user, scope }: Viewer, input: { formationDeadline: string; minDomains: number }) {
  const formationDeadline = input.formationDeadline ? fromInput(input.formationDeadline) : null;
  await withCycle(scope.cycleId, async (tx, cycle) => {
    const minute = (date: Date | null) => date && Math.floor(date.getTime() / 60_000);
    if (formationDeadline && minute(formationDeadline) !== minute(cycle.formationDeadline) && formationDeadline <= new Date()) {
      throw new HttpError(400, "A new deadline must be in the future");
    }
    const domains = await tx.domain.count({ where: { cycleId: cycle.id, active: true } });
    if (input.minDomains !== cycle.minDomains && input.minDomains > domains) {
      throw new HttpError(400, "Add at least that many domains first");
    }
    await tx.cycle.update({ where: { id: cycle.id }, data: { formationDeadline, minDomains: input.minDomains } });
    await audit(tx, cycle.id, user.id, "cycle.saved", {
      before: { formationDeadline: cycle.formationDeadline?.toISOString() ?? null, minDomains: cycle.minDomains },
      after: { formationDeadline: formationDeadline?.toISOString() ?? null, minDomains: input.minDomains },
    });
  });
}

type ListChange = { action: "add" | "remove" | "rename" | "activate" | "deactivate"; value: string; name?: string };

// Taking a domain out of use must leave enough for its batch.
async function assertSpare(tx: Prisma.TransactionClient, cycleId: string) {
  const cycle = await tx.cycle.findUniqueOrThrow({ where: { id: cycleId } });
  if ((await tx.domain.count({ where: { cycleId, active: true } })) <= cycle.minDomains) {
    throw new HttpError(409, "Lower the domain minimum first");
  }
}

// Except for an addition, `value` is a domain's id.
export async function changeList({ user, scope }: Viewer, { action, value, name }: ListChange) {
  const { cycleId } = scope;
  try {
    await db.$transaction(async (tx) => {
      if (action === "add") {
        // Commas separate several domains; ones already listed are skipped.
        const names = value.split(",").map((part) => part.trim()).filter(Boolean);
        if (!names.length || names.some((part) => part.length > 100)) throw new HttpError(400, "Each domain needs 1 to 100 characters");
        const { count } = await tx.domain.createMany({ data: names.map((part) => ({ cycleId, name: part })), skipDuplicates: true });
        if (!count) throw new HttpError(409, "Already on the list");
      } else if (action !== "remove") {
        const domain = await tx.domain.findFirst({ where: { id: value, cycleId } });
        if (!domain) throw new HttpError(404, "Domain not found");
        if (action === "rename" && !name) throw new HttpError(400, "Enter the new name");
        if (action === "deactivate" && domain.active) await assertSpare(tx, cycleId);
        await tx.domain.update({ where: { id: value }, data: action === "rename" ? { name } : { active: action === "activate" } });
      } else {
        const domain = await tx.domain.findFirst({ where: { id: value, cycleId }, include: { _count: { select: { teams: true } } } });
        if (!domain) throw new HttpError(404, "Domain not found");
        if (domain._count.teams) throw new HttpError(409, "Teams have chosen this domain");
        if (domain.active) await assertSpare(tx, cycleId);
        await tx.domain.delete({ where: { id: value } });
      }
      await audit(tx, scope.cycleId, user.id, `domain.${action}`, { value, ...(name && { name }) });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "Already on the list");
    throw error;
  }
}

export async function saveMarking({ user, scope }: Viewer, review: "1" | "2" | "3", categories: Category[]) {
  await withCycle(scope.cycleId, async (tx, cycle) => {
    if (await tx.mark.count({ where: { review: { number: Number(review), team: { cycleId: cycle.id } } } })) {
      throw new HttpError(409, "Marks have been given for this review, so its categories are fixed");
    }
    const before = markingOf(cycle);
    await tx.cycle.update({ where: { id: cycle.id }, data: { marking: { ...before, [review]: categories } } });
    await audit(tx, cycle.id, user.id, "marking.saved", { review, before: before[review], after: categories });
  });
}
