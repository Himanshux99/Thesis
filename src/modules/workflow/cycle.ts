import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fromInput } from "@/lib/time";
import { audit, withCycle } from "@/modules/allocation/store";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { markingOf, type Category } from "@/modules/reviews/marking";

export const listCycles = ({ scope }: Viewer) =>
  db.cycle.findMany({ where: { departmentId: scope.departmentId }, orderBy: { name: "desc" } });

export const listDomains = ({ scope }: Viewer) =>
  db.domain.findMany({ where: { departmentId: scope.departmentId }, orderBy: { name: "asc" } });

export const listDivisions = ({ scope }: Viewer) =>
  db.division.findMany({ where: { departmentId: scope.departmentId }, orderBy: { name: "asc" } });

// The new cycle becomes the only active one; the old ones stay readable.
export async function createCycle({ user, scope }: Viewer, name: string) {
  const { departmentId } = scope;
  try {
    await db.$transaction(async (tx) => {
      const last = await tx.cycle.findFirst({ where: { departmentId, active: true } });
      await tx.cycle.updateMany({ where: { departmentId }, data: { active: false } });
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
      await audit(tx, cycle.id, user.id, "cycle.created", { name, previous: last?.name ?? null });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "A cycle with that name already exists");
    throw error;
  }
}

// Undoes a new cycle started by mistake, or reopens an earlier one.
export async function activateCycle({ user, scope }: Viewer, cycleId: string) {
  const { departmentId } = scope;
  await db.$transaction(async (tx) => {
    const cycle = await tx.cycle.findFirst({ where: { id: cycleId, departmentId } });
    if (!cycle) throw new HttpError(404, "Cycle not found");
    // All off first: the database allows one active cycle per department.
    await tx.cycle.updateMany({ where: { departmentId }, data: { active: false } });
    await tx.cycle.update({ where: { id: cycleId }, data: { active: true } });
    await audit(tx, cycleId, user.id, "cycle.activated", { name: cycle.name });
  });
}

export async function saveCycleSettings({ user, scope }: Viewer, input: { formationDeadline: string; minDomains: number }) {
  const formationDeadline = input.formationDeadline ? fromInput(input.formationDeadline) : null;
  await withCycle(scope.cycleId, async (tx, cycle) => {
    const minute = (date: Date | null) => date && Math.floor(date.getTime() / 60_000);
    if (formationDeadline && minute(formationDeadline) !== minute(cycle.formationDeadline) && formationDeadline <= new Date()) {
      throw new HttpError(400, "A new deadline must be in the future");
    }
    const domains = await tx.domain.count({ where: { departmentId: scope.departmentId } });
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

type ListChange = { list: "domain" | "division"; action: "add" | "remove"; value: string };

// For a removal, `value` is a domain's id or a division's name.
export async function changeList({ user, scope }: Viewer, { list, action, value }: ListChange) {
  const { departmentId } = scope;
  try {
    await db.$transaction(async (tx) => {
      if (list === "domain" && action === "add") await tx.domain.create({ data: { departmentId, name: value } });
      else if (list === "domain") {
        const domain = await tx.domain.findFirst({ where: { id: value, departmentId }, include: { _count: { select: { teams: true } } } });
        if (!domain) throw new HttpError(404, "Domain not found");
        if (domain._count.teams) throw new HttpError(409, "Teams have chosen this domain");
        const cycle = await tx.cycle.findFirst({ where: { departmentId, active: true } });
        if (cycle && (await tx.domain.count({ where: { departmentId } })) <= cycle.minDomains) {
          throw new HttpError(409, "Lower the domain minimum first");
        }
        await tx.domain.delete({ where: { id: value } });
      } else if (action === "add") await tx.division.create({ data: { departmentId, name: value.toUpperCase() } });
      else {
        const { count } = await tx.division.deleteMany({ where: { departmentId, name: value } });
        if (!count) throw new HttpError(404, "Division not found");
      }
      await audit(tx, scope.cycleId, user.id, `${list}.${action}`, { value });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "Already on the list");
    throw error;
  }
}

export async function saveMarking({ user, scope }: Viewer, review: "1" | "2", categories: Category[]) {
  await withCycle(scope.cycleId, async (tx, cycle) => {
    if (await tx.mark.count({ where: { review: { number: Number(review), team: { cycleId: cycle.id } } } })) {
      throw new HttpError(409, "Marks have been given for this review, so its categories are fixed");
    }
    const before = markingOf(cycle);
    await tx.cycle.update({ where: { id: cycle.id }, data: { marking: { ...before, [review]: categories } } });
    await audit(tx, cycle.id, user.id, "marking.saved", { review, before: before[review], after: categories });
  });
}
