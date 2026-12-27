import { describe, expect, it } from "vitest";
import { askNext, close, settle, type State } from "@/modules/allocation/engine";

const day = (n: number) => new Date(Date.UTC(2030, 0, n));

function world(rounds = 3): State {
  const state: State = {
    deadlines: Array.from({ length: rounds }, (_, i) => day((i + 1) * 10)),
    capacity: 3,
    published: new Set(["a", "b", "c"]),
    preferences: new Map([["t", ["a", "b", "c"]]]),
    accepted: new Map(),
    requests: [],
  };
  askNext(state, "t", 0, 1);
  return state;
}
const rows = (state: State) => state.requests.map((r) => `${r.mentorId}:${r.round}:${r.status}`);

describe("rounds", () => {
  it("a rejection goes to the next mentor at once, until the next round's deadline", () => {
    const state = world();
    close(state, state.requests[0], "rejected", day(5));
    expect(rows(state)).toEqual(["a:1:rejected", "b:2:pending"]);
  });

  it("a last-moment rejection still gets the whole next round", () => {
    const state = world();
    close(state, state.requests[0], "rejected", day(10));
    expect(rows(state)[1]).toBe("b:2:pending");
  });

  it("a missed deadline expires at the deadline; missed rounds catch up; repeating changes nothing", () => {
    const state = world();
    settle(state, day(25));
    const after = ["a:1:expired", "b:2:expired", "c:3:pending"];
    expect(rows(state)).toEqual(after);
    expect(state.requests[0].decidedAt).toEqual(day(10));
    settle(state, day(25));
    expect(rows(state)).toEqual(after);
    settle(state, day(31));
    expect(rows(state)).toEqual(["a:1:expired", "b:2:expired", "c:3:expired"]);
  });

  it("nothing expires on the deadline itself", () => {
    const state = world();
    settle(state, day(10));
    expect(rows(state)).toEqual(["a:1:pending"]);
  });

  it("skips full and unpublished mentors", () => {
    const state = world();
    state.accepted.set("b", 3);
    close(state, state.requests[0], "rejected", day(5));
    expect(rows(state)[1]).toBe("c:2:pending");

    const gone = world();
    gone.published.delete("b");
    close(gone, gone.requests[0], "rejected", day(5));
    expect(rows(gone)[1]).toBe("c:2:pending");
  });

  it("turns away a team waiting on a mentor who filled up", () => {
    const state = world();
    state.accepted.set("a", 3);
    settle(state, day(5));
    expect(rows(state)).toEqual(["a:1:rejected", "b:2:pending"]);
  });

  it("stops after the last round or the last choice", () => {
    const short = world(1);
    close(short, short.requests[0], "rejected", day(5));
    expect(rows(short)).toEqual(["a:1:rejected"]);

    const state = world(5);
    settle(state, day(45));
    expect(rows(state)).toEqual(["a:1:expired", "b:2:expired", "c:3:expired"]);
  });
});
