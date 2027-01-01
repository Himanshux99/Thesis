import type { Cycle, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { announce, releaseResults } from "@/modules/notifications/allocation";
import { settle, type Request, type State, type Status } from "./engine";

export type Tx = Prisma.TransactionClient;

// Every change to teams' mentors goes through this lock, then reads fresh state.
export const withCycle = <T>(cycleId: string, run: (tx: Tx, cycle: Cycle) => Promise<T>) =>
  db.$transaction(async (tx) => run(tx, await tx.cycle.update({ where: { id: cycleId }, data: { updatedAt: new Date() } })));

export const audit = (tx: Tx, cycleId: string, actorId: string | null, action: string, data: Prisma.InputJsonValue) =>
  tx.auditLog.create({ data: { cycleId, actorId, action, data } });

export async function loadState(tx: Tx, cycle: Cycle): Promise<State> {
  const cycleId = cycle.id;
  const rounds = await tx.round.findMany({ where: { cycleId }, orderBy: { number: "asc" } });
  const mentors = await tx.cycleMentor.findMany({ where: { cycleId, mentor: { disabledAt: null } } });
  const taken = await tx.allocationRequest.groupBy({ by: ["mentorId"], where: { cycleId, status: "accepted" }, _count: true });
  const requests = await tx.allocationRequest.findMany({
    where: { cycleId, status: "pending" },
    select: { id: true, teamId: true, mentorId: true, rank: true, round: true, status: true, decidedAt: true },
  });
  const choices = await tx.mentorPreference.findMany({ where: { team: { cycleId } }, orderBy: { rank: "asc" } });
  const preferences = new Map<string, string[]>();
  for (const { teamId, mentorId } of choices) preferences.set(teamId, [...(preferences.get(teamId) ?? []), mentorId]);
  return {
    deadlines: rounds.map((round) => round.deadline),
    capacity: cycle.mentorCapacity,
    published: new Set(mentors.map((m) => m.mentorId)),
    preferences,
    accepted: new Map(taken.map((t) => [t.mentorId, t._count])),
    requests,
  };
}

// Writes what changed since `before` (the statuses as loaded). Closed rows go first: one open request per team.
export async function saveState(
  tx: Tx,
  scope: { cycleId: string; departmentId: string },
  state: State,
  before: Map<string, Status>,
  actorId: string | null,
) {
  // Returns what changed, to announce once the transaction has committed.
  const changed = state.requests.filter((r) => r.id && before.get(r.id) !== r.status);
  const added = state.requests.filter((r) => !r.id);
  const groups = new Map<string, Request[]>();
  for (const r of changed) {
    const key = `${r.status} ${r.decidedAt?.getTime()}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  for (const group of groups.values()) {
    const { status, decidedAt } = group[0];
    await tx.allocationRequest.updateMany({ where: { id: { in: group.map((r) => r.id!) } }, data: { status, decidedAt } });
  }
  if (added.length) {
    await tx.allocationRequest.createMany({ data: added.map((r) => ({ ...r, cycleId: scope.cycleId, departmentId: scope.departmentId })) });
  }
  if (changed.length) {
    await tx.auditLog.createMany({
      data: changed.map((r) => ({
        cycleId: scope.cycleId,
        actorId: r.status === "expired" ? null : actorId,
        action: `request.${r.status}`,
        data: { requestId: r.id!, teamId: r.teamId, mentorId: r.mentorId, round: r.round },
      })),
    });
  }
  return [...changed, ...added];
}

export const statuses = (state: State) => new Map(state.requests.map((r) => [r.id!, r.status]));

// Applies missed deadlines. Run before reading or changing allocations, in its own transaction.
export async function advanceExpired(scope: { cycleId: string; departmentId: string }, now = new Date()) {
  const [closed, waiting] = await Promise.all([
    db.round.findMany({ where: { cycleId: scope.cycleId, deadline: { lt: now }, cycle: { active: true } }, select: { number: true } }),
    db.allocationRequest.groupBy({ by: ["round"], where: { cycleId: scope.cycleId, status: "pending" } }),
  ]);
  // With nothing to expire, the last round may still have just ended.
  if (!waiting.some((w) => closed.some((r) => r.number === w.round))) return releaseResults(scope.cycleId);
  const moved = await withCycle(scope.cycleId, async (tx, cycle) => {
    // A closed batch stands still.
    if (!cycle.active || !cycle.allocationStartedAt) return [];
    const state = await loadState(tx, cycle);
    const before = statuses(state);
    settle(state, now);
    return saveState(tx, scope, state, before, null);
  });
  await announce(moved);
}
