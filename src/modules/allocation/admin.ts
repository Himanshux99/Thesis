import { db } from "@/lib/db";
import { fromInput } from "@/lib/time";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { announce, releaseResults } from "@/modules/notifications/allocation";
import { notifyTeam } from "@/modules/notifications";
import { needsApproval } from "@/modules/teams";
import { nextGroupId } from "@/modules/teams/group";
import { membersAsOf, pastIn } from "@/modules/users/history";
import { mentorWhere } from "@/modules/users/roles";
import { askNext, settle } from "./engine";
import { advanceExpired, audit, loadState, saveState, statuses, withCycle } from "./store";

export type Settings = { capacity: number; deadlines: string[]; mentorsToRank?: number; mentorIds?: string[]; rankingDeadline?: string };

export async function saveSettings({ user, scope }: Viewer, settings: Settings) {
  await advanceExpired(scope);
  const deadlines = settings.deadlines.filter(Boolean).map(fromInput);
  if (!deadlines.length) throw new HttpError(400, "Set at least one round deadline");
  await withCycle(scope.cycleId, async (tx, cycle) => {
    const started = !!cycle.allocationStartedAt;
    const rounds = await tx.round.findMany({ where: { cycleId: cycle.id }, orderBy: { number: "asc" } });
    const now = new Date();
    const minute = (date?: Date) => date && Math.floor(date.getTime() / 60_000);
    deadlines.forEach((deadline, i) => {
      if (i && deadline <= deadlines[i - 1]) throw new HttpError(400, "Each round must end after the one before it");
      const old = rounds[i]?.deadline;
      if (minute(old) === minute(deadline)) return;
      if (old && old < now && started) throw new HttpError(409, `Round ${i + 1} has closed and cannot be changed`);
      if (deadline <= now) throw new HttpError(400, "A new deadline must be in the future");
    });
    if (started && deadlines.length < rounds.length) throw new HttpError(409, "Rounds cannot be removed after allocation starts");

    // Left out keeps the saved one; blank removes it.
    const rankingDeadline = settings.rankingDeadline === undefined ? undefined : settings.rankingDeadline ? fromInput(settings.rankingDeadline) : null;
    if (rankingDeadline && minute(rankingDeadline) !== minute(cycle.rankingDeadline ?? undefined)) {
      if (rankingDeadline <= now) throw new HttpError(400, "A new deadline must be in the future");
    }
    if (!started) {
      const last = rankingDeadline === undefined ? cycle.rankingDeadline : rankingDeadline;
      if (last && last >= deadlines[0]) throw new HttpError(400, "Mentor ranking must close before round 1 ends");
    }

    const { capacity, mentorsToRank, mentorIds } = settings;
    if (started) {
      if (mentorsToRank !== undefined || mentorIds || rankingDeadline !== undefined) throw new HttpError(409, "Mentors are fixed once allocation starts");
      if (capacity < cycle.mentorCapacity) throw new HttpError(409, "Capacity cannot be lowered after allocation starts");
    } else {
      if (!mentorsToRank || !mentorIds) throw new HttpError(400, "Choose the mentors and how many teams rank");
      const ids = [...new Set(mentorIds)];
      const found = await tx.user.count({ where: { id: { in: ids }, ...mentorWhere, disabledAt: null, departmentId: scope.departmentId } });
      if (found !== ids.length) throw new HttpError(404, "Mentor not found");
      if (ids.length < mentorsToRank) throw new HttpError(400, `Publish at least ${mentorsToRank} mentors`);
      await tx.cycleMentor.deleteMany({ where: { cycleId: cycle.id } });
      await tx.cycleMentor.createMany({ data: ids.map((mentorId) => ({ cycleId: cycle.id, mentorId })) });
    }
    await tx.cycle.update({ where: { id: cycle.id }, data: { mentorCapacity: capacity, mentorsToRank, rankingDeadline } });
    await tx.round.deleteMany({ where: { cycleId: cycle.id } });
    await tx.round.createMany({ data: deadlines.map((deadline, i) => ({ cycleId: cycle.id, number: i + 1, deadline })) });
    await audit(tx, cycle.id, user.id, "settings.saved", {
      before: { rankingDeadline: cycle.rankingDeadline?.toISOString() ?? null, capacity: cycle.mentorCapacity, mentorsToRank: cycle.mentorsToRank, deadlines: rounds.map((r) => r.deadline.toISOString()) },
      after: { ...settings, deadlines: deadlines.map((d) => d.toISOString()) },
    });
  });
}

export async function startAllocation({ user, scope }: Viewer) {
  const asked = await withCycle(scope.cycleId, async (tx, cycle) => {
    if (cycle.allocationStartedAt) throw new HttpError(409, "Allocation has already started");
    const now = new Date();
    // Requests left over from before rounds existed.
    await tx.allocationRequest.updateMany({ where: { cycleId: cycle.id, status: "pending" }, data: { status: "cancelled", decidedAt: now } });
    const state = await loadState(tx, cycle);
    if (!state.deadlines.length || state.deadlines[0] <= now) throw new HttpError(409, "Set future round deadlines first");
    if (state.published.size < cycle.mentorsToRank) throw new HttpError(409, `Publish at least ${cycle.mentorsToRank} mentors first`);
    const teams = await tx.team.findMany({
      where: { cycleId: cycle.id, lockedAt: { not: null }, requests: { none: { status: "accepted" } } },
      include: { members: { select: { userId: true } } },
      orderBy: { lockedAt: "asc" },
    });
    for (const team of teams) if (!needsApproval(team)) askNext(state, team.id, 0, 1);
    await tx.cycle.update({ where: { id: cycle.id }, data: { allocationStartedAt: now, resultsHeldSince: cycle.resultsHeldSince ?? now } });
    const added = await saveState(tx, scope, state, statuses(state), user.id);
    await audit(tx, cycle.id, user.id, "allocation.started", { teams: state.requests.length });
    return added;
  });
  await announce(asked);
}

// Incomplete teams: approving also locks them.
export async function approveTeam({ user, scope }: Viewer, teamId: string) {
  await withCycle(scope.cycleId, async (tx, cycle) => {
    const team = await tx.team.findFirst({ where: { id: teamId, ...scope } });
    if (!team) throw new HttpError(404, "Team not found");
    const now = new Date();
    const groupId = team.groupId ?? (await nextGroupId(tx, cycle));
    await tx.team.update({ where: { id: teamId }, data: { approvedAt: now, lockedAt: team.lockedAt ?? now, groupId } });
    await tx.teamInvite.deleteMany({ where: { teamId } });
    await audit(tx, scope.cycleId, user.id, "team.approved", { teamId });
  });
  await notifyTeam(teamId, "The admin approved and locked your team", { email: true });
}

// Pairs an unmatched team with any mentor. Capacity does not limit this.
export async function manualMatch({ user, scope }: Viewer, teamId: string, mentorId: string) {
  await advanceExpired(scope);
  const moved = await withCycle(scope.cycleId, async (tx, cycle) => {
    const team = await tx.team.findFirst({ where: { id: teamId, ...scope }, include: { requests: true } });
    if (!team) throw new HttpError(404, "Team not found");
    if (!team.lockedAt) throw new HttpError(409, "Approve this team first");
    if (team.requests.some((r) => r.status === "accepted")) throw new HttpError(409, "This team already has a mentor");
    const mentor = await tx.user.findFirst({
      where: { id: mentorId, ...mentorWhere, disabledAt: null, departmentId: scope.departmentId },
    });
    if (!mentor) throw new HttpError(404, "Mentor not found");
    const now = new Date();
    await tx.allocationRequest.updateMany({ where: { teamId, status: "pending" }, data: { status: "cancelled", decidedAt: now } });
    await tx.allocationRequest.create({
      data: { teamId, mentorId, status: "accepted", round: 0, decidedAt: now, ...scope },
    });
    await audit(tx, cycle.id, user.id, "match.manual", { teamId, mentorId });
    if (!cycle.allocationStartedAt) return [];
    const state = await loadState(tx, cycle);
    const before = statuses(state);
    settle(state, now);
    return saveState(tx, scope, state, before, user.id);
  });
  await announce([{ teamId, mentorId, status: "accepted", rank: null, round: 0, decidedAt: null }, ...moved]);
}

export async function adminOverview({ scope }: Viewer) {
  const teamRows = db.team.findMany({
    where: scope,
    include: {
      members: { include: { user: { select: { id: true, name: true, rollNumber: true, branch: true, division: true, past: pastIn(scope.cycleId) } } } },
      requests: { include: { mentor: { select: { name: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      preferences: { select: { rank: true } },
    },
    orderBy: { code: "asc" },
  });
  const mentorRows = db.user.findMany({
    where: { ...mentorWhere, disabledAt: null, departmentId: scope.departmentId },
    select: {
      id: true,
      name: true,
      published: { where: { cycleId: scope.cycleId } },
      requests: { where: { cycleId: scope.cycleId }, select: { status: true } },
    },
    orderBy: { name: "asc" },
  });
  const choiceRows = db.mentorPreference.findMany({ where: { team: scope }, select: { mentorId: true, rank: true } });
  const [teams, mentors, choices] = await Promise.all([teamRows, mentorRows, choiceRows]);
  return {
    teams: teams.map((t) => ({ ...t, members: membersAsOf(t.members) })),
    mentors: mentors.map((m) => ({
      id: m.id,
      name: m.name,
      published: m.published.length > 0,
      taken: m.requests.filter((r) => r.status === "accepted").length,
      declined: m.requests.filter((r) => r.status === "rejected" || r.status === "expired").length,
      first: choices.filter((c) => c.mentorId === m.id && c.rank === 1).length,
      ranked: choices.filter((c) => c.mentorId === m.id).length,
    })),
  };
}

// Ends allocation early: the open round closes now, waiting requests lapse and students see their mentors.
export async function endAllocation({ user, scope }: Viewer) {
  await advanceExpired(scope);
  await withCycle(scope.cycleId, async (tx, { id: cycleId, allocationStartedAt }) => {
    if (!allocationStartedAt) throw new HttpError(409, "Allocation has not started");
    const now = new Date();
    const open = await tx.round.findFirst({ where: { cycleId, deadline: { gte: now } }, orderBy: { number: "asc" } });
    if (!open) throw new HttpError(409, "Allocation has already ended");
    await tx.round.update({ where: { cycleId_number: { cycleId, number: open.number } }, data: { deadline: new Date(now.getTime() - 1) } });
    await tx.round.deleteMany({ where: { cycleId, number: { gt: open.number } } });
    const { count } = await tx.allocationRequest.updateMany({ where: { cycleId, status: "pending" }, data: { status: "cancelled", decidedAt: now } });
    await audit(tx, cycleId, user.id, "allocation.ended", { closed: count });
  });
  await releaseResults(scope.cycleId);
}

// Withdrawing takes allocation back to before the start, keeping rankings and matches, so mentors can be
// changed and it can be started again. Deleting also removes every ranking and match.
export async function resetAllocation({ user, scope }: Viewer, mode: "withdraw" | "delete") {
  await withCycle(scope.cycleId, async (tx, cycle) => {
    if (mode === "withdraw" && !cycle.allocationStartedAt) throw new HttpError(409, "Allocation has not started");
    const cycleId = cycle.id;
    const closing = mode === "delete" ? (["pending", "accepted"] as const) : (["pending"] as const);
    const { count } = await tx.allocationRequest.updateMany({
      where: { cycleId, status: { in: [...closing] } },
      data: { status: "cancelled", decidedAt: new Date() },
    });
    if (mode === "delete") await tx.mentorPreference.deleteMany({ where: { team: { cycleId } } });
    await tx.cycle.update({ where: { id: cycleId }, data: { allocationStartedAt: null, ...(mode === "delete" && { resultsHeldSince: null }) } });
    await audit(tx, cycleId, user.id, `allocation.${mode}`, { closed: count });
  });
}
