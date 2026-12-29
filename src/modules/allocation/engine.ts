// The round rules, with no database: load the state, change it here, save what changed.
export type Status = "pending" | "accepted" | "rejected" | "expired" | "cancelled";

export type Request = {
  id?: string; // absent until saved
  teamId: string;
  mentorId: string;
  rank: number | null;
  round: number;
  status: Status;
  decidedAt: Date | null;
};

export type State = {
  deadlines: Date[]; // round 1 first
  capacity: number;
  published: Set<string>;
  preferences: Map<string, string[]>; // team to mentor ids, best first
  accepted: Map<string, number>; // mentor to accepted teams
  requests: Request[];
};

type Held = { active: boolean; resultsHeldSince: Date | null };

// Set while students may not yet see their mentor: the moment the held allocation started.
export const hiddenSince = ({ active, resultsHeldSince }: Held) => (active ? resultsHeldSince : null);

// What a student may see of their team's requests. Matches made before allocation started stay visible.
export function studentRequests<T extends { status: Status; decidedAt: Date | null }>(cycle: Held, requests: T[]) {
  const since = hiddenSince(cycle);
  if (!since) return requests;
  return requests.filter((r) => r.status === "accepted" && !!r.decidedAt && r.decidedAt < since);
}

export const isFull = (state: State, mentorId: string) => (state.accepted.get(mentorId) ?? 0) >= state.capacity;

// The round running at a moment, counting its deadline as part of it. 0 once all have closed.
export const roundAt = (state: State, at: Date) => state.deadlines.findIndex((deadline) => deadline >= at) + 1;

// Asks the team's next choice after `rank` who still has room.
export function askNext(state: State, teamId: string, rank: number, round: number) {
  const choices = state.preferences.get(teamId) ?? [];
  for (let i = rank; i < choices.length; i++) {
    const mentorId = choices[i];
    if (!state.published.has(mentorId) || isFull(state, mentorId)) continue;
    state.requests.push({ teamId, mentorId, rank: i + 1, round, status: "pending", decidedAt: null });
    return;
  }
}

// Closes a request and moves the team on. With no next choice or round it waits for manual matching.
export function close(state: State, request: Request, status: "rejected" | "expired", at: Date) {
  request.status = status;
  request.decidedAt = at;
  const round = roundAt(state, at);
  if (request.rank && round && round < state.deadlines.length) askNext(state, request.teamId, request.rank, round + 1);
}

// Expires missed deadlines in order, then turns away teams waiting on a full mentor. Safe to repeat.
export function settle(state: State, now: Date) {
  for (;;) {
    const pending = state.requests.filter((r) => r.status === "pending").sort((a, b) => a.round - b.round);
    const overdue = pending.find((r) => r.round <= state.deadlines.length && state.deadlines[r.round - 1] < now);
    if (overdue) {
      close(state, overdue, "expired", state.deadlines[overdue.round - 1]);
      continue;
    }
    const blocked = pending.find((r) => isFull(state, r.mentorId));
    if (!blocked) return;
    close(state, blocked, "rejected", now);
  }
}
