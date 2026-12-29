import { db } from "@/lib/db";
import { notifyTeam } from "@/modules/notifications";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { announce } from "@/modules/notifications/allocation";
import { getLedTeam, needsApproval } from "@/modules/teams";
import { membersAsOf, pastIn } from "@/modules/users/history";
import { close, hiddenSince, isFull, settle } from "./engine";
import { advanceExpired, audit, loadState, saveState, statuses, withCycle, type Tx } from "./store";

export { advanceExpired };

export const getCycle = ({ scope }: Viewer) =>
  db.cycle.findUniqueOrThrow({ where: { id: scope.cycleId }, include: { rounds: { orderBy: { number: "asc" } } } });

// Published mentors and how many teams each has accepted.
export async function listMentors({ scope }: Viewer) {
  const mentors = await db.user.findMany({
    where: { disabledAt: null, published: { some: { cycleId: scope.cycleId } } },
    select: {
      id: true,
      name: true,
      expertise: { where: { cycleId: scope.cycleId }, select: { name: true }, orderBy: { name: "asc" } },
      requests: { where: { cycleId: scope.cycleId, status: "accepted" }, select: { id: true } },
    },
    orderBy: { name: "asc" },
  });
  return mentors.map(({ id, name, expertise, requests }) => ({ id, name, domains: expertise.map((d) => d.name), taken: requests.length }));
}

export async function listRequests({ user, scope }: Viewer) {
  const requests = await db.allocationRequest.findMany({
    where: { ...scope, mentorId: user.id, status: { in: ["pending", "accepted"] } },
    include: {
      team: {
        include: {
          members: { include: { user: { select: { id: true, name: true, branch: true, division: true, rollNumber: true, past: pastIn(scope.cycleId) } } } },
          topics: { where: { status: "approved" }, select: { title: true } },
          reviews: { select: { number: true, status: true } },
        },
      },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return requests.map((r) => ({ ...r, team: { ...r.team, members: membersAsOf(r.team.members) } }));
}

// Just the names, for the mentor's sidebar.
export async function acceptedTeams({ user, scope }: Viewer) {
  const requests = await db.allocationRequest.findMany({
    where: { ...scope, mentorId: user.id, status: "accepted" },
    select: { teamId: true, team: { select: { groupId: true, code: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return requests.map((r) => ({ id: r.teamId, name: r.team.groupId ?? r.team.code }));
}

export const rankingClosed = (cycle: { rankingDeadline: Date | null }) =>
  !!cycle.rankingDeadline && cycle.rankingDeadline < new Date();

export async function savePreferences(viewer: Viewer, mentorIds: string[]) {
  const team = await getLedTeam(viewer);
  if (!team.lockedAt) throw new HttpError(409, "Lock your team first");
  if (needsApproval(team)) throw new HttpError(409, "A team under 3 members needs admin approval first");
  await withCycle(viewer.scope.cycleId, async (tx, cycle) => {
    if (cycle.allocationStartedAt) throw new HttpError(409, "Allocation has started, so rankings are closed");
    if (rankingClosed(cycle)) throw new HttpError(409, "The mentor ranking deadline has passed");
    const state = await loadState(tx, cycle);
    if (mentorIds.length !== cycle.mentorsToRank || new Set(mentorIds).size !== mentorIds.length) {
      throw new HttpError(400, `Choose ${cycle.mentorsToRank} different mentors`);
    }
    for (const id of mentorIds) {
      if (!state.published.has(id)) throw new HttpError(404, "Mentor not found");
      if (isFull(state, id)) throw new HttpError(409, "One of these mentors has no free slot");
    }
    await tx.mentorPreference.deleteMany({ where: { teamId: team.id } });
    await tx.mentorPreference.createMany({ data: mentorIds.map((mentorId, i) => ({ teamId: team.id, mentorId, rank: i + 1 })) });
  });
}

// A mentor reaches their own requests; the admin any in the department.
const own = ({ user }: Viewer) => (user.role === "super_admin" ? {} : { mentorId: user.id });

async function openRequest(tx: Tx, viewer: Viewer, requestId: string) {
  const request = await tx.allocationRequest.findFirst({ where: { id: requestId, ...own(viewer), ...viewer.scope } });
  if (!request) throw new HttpError(404, "Request not found");
  if (request.status !== "pending") throw new HttpError(409, "This request is no longer open");
  return request;
}

export async function decide(viewer: Viewer, requestId: string, decision: "accept" | "reject") {
  const { scope, user } = viewer;
  await advanceExpired(scope);
  const moved = await withCycle(scope.cycleId, async (tx, cycle) => {
    await openRequest(tx, viewer, requestId);
    if (!cycle.allocationStartedAt) throw new HttpError(409, "Allocation has not started");
    const state = await loadState(tx, cycle);
    const before = statuses(state);
    const request = state.requests.find((r) => r.id === requestId)!;
    const now = new Date();
    if (state.deadlines[request.round - 1] < now) throw new HttpError(409, "The deadline for this request has passed");
    if (decision === "accept") {
      const { mentorId } = request;
      if (isFull(state, mentorId)) throw new HttpError(409, mentorId === user.id ? "You have no free slot" : "That mentor has no free slot");
      request.status = "accepted";
      request.decidedAt = now;
      state.accepted.set(mentorId, (state.accepted.get(mentorId) ?? 0) + 1);
    } else {
      close(state, request, "rejected", now);
    }
    settle(state, now); // a mentor who just filled up turns away the rest
    return saveState(tx, scope, state, before, user.id);
  });
  await announce(moved);
}

// Takes an accepted team off its mentor. It goes to its next choice if a round is still open, else to manual matching.
export async function removeTeam(viewer: Viewer, teamId: string) {
  const { user, scope } = viewer;
  await advanceExpired(scope);
  let unseen = false; // the team was never told about this mentor
  const moved = await withCycle(scope.cycleId, async (tx, cycle) => {
    const found = await tx.allocationRequest.findFirst({ where: { teamId, status: "accepted", ...own(viewer), ...scope } });
    if (!found) throw new HttpError(404, "Team not found");
    const now = new Date();
    const since = hiddenSince(cycle);
    unseen = !!since && !(found.decidedAt && found.decidedAt < since);
    await audit(tx, cycle.id, user.id, "match.removed", { teamId, mentorId: found.mentorId });
    if (!cycle.allocationStartedAt) {
      await tx.allocationRequest.update({ where: { id: found.id }, data: { status: "cancelled", decidedAt: now } });
      return [];
    }
    const state = await loadState(tx, cycle);
    const before = statuses(state);
    const { id, mentorId, rank, round, decidedAt } = found;
    const request = { id, teamId, mentorId, rank, round, decidedAt, status: "accepted" as const };
    before.set(id, "accepted");
    state.requests.push(request);
    state.accepted.set(mentorId, state.accepted.get(mentorId)! - 1);
    close(state, state.requests[state.requests.length - 1], "rejected", now);
    state.requests.find((r) => r.id === id)!.status = "cancelled"; // nobody declined it
    settle(state, now);
    return saveState(tx, scope, state, before, user.id);
  });
  await announce(moved);
  if (!unseen) await notifyTeam(teamId, "You no longer have your mentor", { link: "/student", email: true });
}

// The requests of this mentor that ended without a match.
export const listClosedRequests = ({ user, scope }: Viewer) =>
  db.allocationRequest.findMany({
    where: { ...scope, mentorId: user.id, status: { in: ["rejected", "expired", "cancelled"] } },
    select: { id: true, status: true, team: { select: { code: true, groupId: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
