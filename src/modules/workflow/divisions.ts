// A batch's branches and the divisions each one has.
export type Divisions = Record<string, string[]>;

export const divisionsOf = (cycle: { divisions: unknown } | null): Divisions => (cycle?.divisions as Divisions | null) ?? {};

export const hasDivision = (cycle: { divisions: unknown } | null, branch: string, division: string) =>
  divisionsOf(cycle)[branch]?.includes(division) ?? false;

export const classOf = (s: { branch?: string | null; division: string | null }) => [s.branch, s.division].filter(Boolean).join(" ");
