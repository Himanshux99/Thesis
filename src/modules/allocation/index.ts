import { db } from "@/lib/db";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { announce } from "@/modules/notifications/allocation";
import { getLedTeam, needsApproval } from "@/modules/teams";
import { close, isFull, settle } from "./engine";
import { advanceExpired, loadState, saveState, statuses, withCycle, type Tx } from "./store";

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
      expertise: { select: { name: true }, orderBy: { name: "asc" } },
      requests: { where: { cycleId: scope.cycleId, status: "accepted" }, select: { id: true } },
    },
    orderBy: { name: "asc" },
  });
  return mentors.map(({ id, name, expertise, requests }) => ({ id, name, domains: expertise.map((d) => d.name), taken: requests.length }));
}

export const listRequests = ({ user, scope }: Viewer) =>
  db.allocationRequest.findMany({
    where: { ...scope, mentorId: user.id, status: { in: ["pending", "accepted"] } },
    include: {
      team: { include: { members: { include: { user: { select: { id: true, name: true, division: true, rollNumber: true } } } } } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

// Read-only: their topics, reviews and chat stay open to the mentor.
export const listPastTeams = ({ user, scope }: Viewer) =>
  db.allocationRequest.findMany({
    where: { mentorId: user.id, departmentId: scope.departmentId, status: "accepted", cycleId: { not: scope.cycleId } },
    select: { teamId: true, team: { select: { code: true, groupId: true, cycle: { select: { name: true } } } } },
    orderBy: { createdAt: "desc" },
  });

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

async function openRequest(tx: Tx, { user, scope }: Viewer, requestId: string) {
  const request = await tx.allocationRequest.findFirst({ where: { id: requestId, mentorId: user.id, ...scope } });
  if (!request) throw new HttpError(404, "Request not found");
  if (request.status !== "pending") throw new HttpError(409, "This request is no longer open");
  return request;
}

export async function decide(viewer: Viewer, requestId: string, decision: "accept" | "reject") {
  const { user, scope } = viewer;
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
      if (isFull(state, user.id)) throw new HttpError(409, "You have no free slot");
      request.status = "accepted";
      request.decidedAt = now;
      state.accepted.set(user.id, (state.accepted.get(user.id) ?? 0) + 1);
    } else {
      close(state, request, "rejected", now);
    }
    settle(state, now); // a mentor who just filled up turns away the rest
    return saveState(tx, scope, state, before, user.id);
  });
  await announce(moved);
}
