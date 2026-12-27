import { describe, expect, it } from "vitest";
import { makeTeams } from "@/modules/teams/random";

const students = (divisions: Record<string, number>) =>
  Object.entries(divisions).flatMap(([division, n]) => Array.from({ length: n }, (_, i) => ({ id: `${division}${i}`, division })));

describe("random teams", () => {
  it("places everyone exactly once, at most 4 to a team, small teams only when unavoidable", () => {
    for (let n = 0; n <= 40; n++) {
      const teams = makeTeams(students({ A: n }));
      expect(new Set(teams.flat().map((s) => s.id)).size).toBe(n);
      expect(teams.flat()).toHaveLength(n);
      expect(teams.every((t) => t.length <= 4)).toBe(true);
      if (n >= 3 && n !== 5) expect(teams.every((t) => t.length >= 3)).toBe(true);
    }
  });

  it("strands nobody across mixed divisions", () => {
    for (let a = 0; a <= 8; a++)
      for (let b = 0; b <= 8; b++)
        for (let c = 0; c <= 8; c++) {
          const n = a + b + c;
          const teams = makeTeams(students({ A: a, B: b, C: c }));
          expect(new Set(teams.flat().map((s) => s.id)).size).toBe(n);
          expect(teams.every((t) => t.length <= 4)).toBe(true);
          if (n >= 3 && n !== 5) expect(teams.every((t) => t.length >= 3), `${a},${b},${c}`).toBe(true);
        }
  });

  it("keeps divisions together where the numbers allow", () => {
    const teams = makeTeams(students({ A: 8, B: 7, C: 3 }));
    expect(teams.every((t) => new Set(t.map((s) => s.division)).size === 1)).toBe(true);
  });

  it("mixes only the leftovers", () => {
    const teams = makeTeams(students({ A: 5, B: 2 }));
    expect(teams.map((t) => t.length).sort()).toEqual([3, 4]);
    expect(teams.some((t) => t.length === 4 && t.every((s) => s.division === "A"))).toBe(true);
  });
});
