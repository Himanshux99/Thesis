// Random teams of 3 or 4, keeping a division, then a branch, together where the numbers allow. No database.
type Student = { branch?: string | null; division: string | null };
const key = (s: Student) => `${s.branch}|${s.division}`;

function shuffle<T>(items: T[], random: () => number) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Cuts off as many full teams as possible. 1, 2 and 5 cannot be split into threes and fours.
function cut<T>(items: T[]) {
  const usable = items.length < 3 ? 0 : items.length === 5 ? 4 : items.length;
  const count = Math.ceil(usable / 4);
  const teams: T[][] = [];
  for (let i = 0, start = 0; i < count; i++) {
    const size = Math.floor(usable / count) + (i < usable % count ? 1 : 0);
    teams.push(items.slice(start, (start += size)));
  }
  return { teams, rest: items.slice(usable) };
}

export function makeTeams<T extends Student>(students: T[], random: () => number = Math.random) {
  const divisions = new Map<string, T[]>();
  for (const s of shuffle(students, random)) divisions.set(key(s), [...(divisions.get(key(s)) ?? []), s]);
  const cuts = [...divisions.values()].map(cut);
  // Sorted, so leftovers of one branch end up next to each other.
  const mixed = cut(cuts.flatMap((c) => c.rest).sort((a, b) => key(a).localeCompare(key(b))));
  const teams = [...cuts.flatMap((c) => c.teams), ...mixed.teams];
  const alone: T[] = [];
  for (const student of mixed.rest) {
    const open = teams.filter((t) => t.length < 4);
    const home = open.find((t) => t.some((m) => key(m) === key(student))) ?? open.find((t) => t.some((m) => m.branch === student.branch)) ?? open[0];
    if (home) home.push(student);
    else alone.push(student);
  }
  // One or two left over: full teams each lend a member until the small team reaches three.
  while (alone.length && alone.length < 3) {
    const full = teams.filter((t) => t.length === 4);
    const lender = full.find((t) => t.some((m) => key(m) === key(alone[0]))) ?? full[0];
    if (!lender) break;
    const same = lender.findIndex((m) => key(m) === key(alone[0]));
    alone.push(...lender.splice(same < 0 ? lender.length - 1 : same, 1));
  }
  return alone.length ? [...teams, alone] : teams;
}
