import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fromInput } from "@/lib/time";
import { audit, withCycle } from "@/modules/allocation/store";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { markingOf, type Category } from "@/modules/reviews/marking";

export const listCycles = ({ scope }: Viewer) =>
  db.cycle.findMany({ where: { departmentId: scope.departmentId }, orderBy: { name: "desc" } });

export const listDomains = ({ scope }: Viewer) =>
  db.domain.findMany({ where: { departmentId: scope.departmentId }, include: { _count: { select: { teams: true } } }, orderBy: { name: "asc" } });

export const listDivisions = ({ scope }: Viewer) =>
  db.division.findMany({ where: { departmentId: scope.departmentId }, orderBy: { name: "asc" } });

// Starts another batch beside the open ones, with the settings of the one on screen.
export async function createCycle({ user, scope }: Viewer, name: string) {
  const { departmentId } = scope;
  try {
    await db.$transaction(async (tx) => {
      const last = await tx.cycle.findFirst({ where: { id: scope.cycleId, departmentId } });
      const cycle = await tx.cycle.create({
        data: {
          departmentId,
          name,
          mentorsToRank: last?.mentorsToRank,
          mentorCapacity: last?.mentorCapacity,
          minDomains: last?.minDomains,
          marking: (last?.marking as Prisma.InputJsonValue | null) ?? undefined,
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
      const students = await tx.user.findMany({ where, select: { id: true, division: true, rollNumber: true } });
      if (!students.length) throw new HttpError(409, "That batch has no students to promote");
      const ids = students.map((s) => s.id);
      // Promoting someone back makes that batch current again, so its old snapshot goes.
      await tx.pastEnrollment.deleteMany({ where: { userId: { in: ids }, cycleId: { in: [from, to] } } });
      await tx.pastEnrollment.createMany({
        data: students.map(({ id, division, rollNumber }) => ({ userId: id, cycleId: from, division, rollNumber })),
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
    const domains = await tx.domain.count({ where: { departmentId: scope.departmentId, active: true } });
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

type ListChange = { list: "domain" | "division"; action: "add" | "remove" | "rename" | "activate" | "deactivate"; value: string; name?: string };

// Taking a domain out of use must leave enough for the strictest open batch.
async function assertSpare(tx: Prisma.TransactionClient, departmentId: string) {
  const cycle = await tx.cycle.findFirst({ where: { departmentId, active: true }, orderBy: { minDomains: "desc" } });
  if (cycle && (await tx.domain.count({ where: { departmentId, active: true } })) <= cycle.minDomains) {
    throw new HttpError(409, "Lower the domain minimum first");
  }
}

// Except for an addition, `value` is a domain's id or a division's name.
export async function changeList({ user, scope }: Viewer, { list, action, value, name }: ListChange) {
  const { departmentId } = scope;
  try {
    await db.$transaction(async (tx) => {
      if (list === "division" && action !== "add" && action !== "remove") throw new HttpError(400, "Invalid request");
      if (list === "domain" && action === "add") await tx.domain.create({ data: { departmentId, name: value } });
      else if (list === "domain" && action !== "remove") {
        const domain = await tx.domain.findFirst({ where: { id: value, departmentId } });
        if (!domain) throw new HttpError(404, "Domain not found");
        if (action === "rename" && !name) throw new HttpError(400, "Enter the new name");
        if (action === "deactivate" && domain.active) await assertSpare(tx, departmentId);
        await tx.domain.update({ where: { id: value }, data: action === "rename" ? { name } : { active: action === "activate" } });
      } else if (list === "domain") {
        const domain = await tx.domain.findFirst({ where: { id: value, departmentId }, include: { _count: { select: { teams: true } } } });
        if (!domain) throw new HttpError(404, "Domain not found");
        if (domain._count.teams) throw new HttpError(409, "Teams have chosen this domain");
        if (domain.active) await assertSpare(tx, departmentId);
        await tx.domain.delete({ where: { id: value } });
      } else if (action === "add") await tx.division.create({ data: { departmentId, name: value.toUpperCase() } });
      else {
        const { count } = await tx.division.deleteMany({ where: { departmentId, name: value } });
        if (!count) throw new HttpError(404, "Division not found");
      }
      await audit(tx, scope.cycleId, user.id, `${list}.${action}`, { value, ...(name && { name }) });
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
