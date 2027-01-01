import { getCycle } from "@/modules/allocation";
import { adminOverview } from "@/modules/allocation/admin";
import type { Viewer } from "@/modules/auth/guard";
import { allMarks } from "@/modules/reviews";
import { listUnteamed } from "@/modules/teams/admin";
import { listDomains } from "@/modules/workflow/cycle";
import { classOf } from "@/modules/workflow/divisions";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";

const average = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);
const BANDS = ["0–19", "20–39", "40–59", "60–79", "80–100"];

export async function analytics(viewer: Viewer) {
  const [{ mentors }, unteamed, { marking, teams }, cycle, domains] = await Promise.all([
    adminOverview(viewer),
    listUnteamed(viewer),
    allMarks(viewer),
    getCycle(viewer),
    listDomains(viewer),
  ]);

  // Every marked student's score per review, as a percentage: maximums differ between batches and reviews.
  const scores = new Map<string, number[]>();
  const reviews = REVIEWS.map((number) => {
    const categories = marking[`${number}` as const];
    const max = categories.reduce((sum, c) => sum + c.max, 0);
    const marked = teams.flatMap((team) =>
      team.reviews.filter((r) => r.number === number).flatMap((r) => r.marks.map((m) => ({ userId: m.userId, marks: m.marks as Record<string, number> }))),
    );
    const totals = marked.map(({ userId, marks }) => {
      const total = Object.values(marks).reduce((a, b) => a + b, 0);
      const percent = max ? Math.min(100, Math.round((total / max) * 100)) : 0;
      scores.set(userId, [...(scores.get(userId) ?? []), percent]);
      return percent;
    });
    return {
      name: reviewName(number),
      marked: totals.length,
      average: average(totals),
      highest: totals.length ? Math.max(...totals) : null,
      lowest: totals.length ? Math.min(...totals) : null,
      bands: BANDS.map((label, i) => ({ label, count: totals.filter((t) => Math.min(4, Math.floor(t / 20)) === i).length })),
      categories: categories.map((c) => ({ name: c.name, average: average(marked.map((m) => Math.min(100, ((m.marks[c.name] ?? 0) / c.max) * 100))) })),
    };
  });

  const hasMentor = (team: (typeof teams)[number]) => team.requests.length > 0; // only accepted ones are read
  const students = [
    ...teams.flatMap((team) => team.members.map((m) => ({ id: m.userId, group: classOf(m.user), teamed: true, mentored: hasMentor(team) }))),
    ...unteamed.map((s) => ({ id: s.id, group: classOf(s), teamed: false, mentored: false })),
  ];
  const share = (list: typeof students) => ({
    students: list.length,
    teamed: list.filter((s) => s.teamed).length,
    mentored: list.filter((s) => s.mentored).length,
    average: average(list.flatMap((s) => scores.get(s.id) ?? [])),
  });
  const classes = [...new Set(students.map((s) => s.group))]
    .sort()
    .map((group) => ({ name: group || "Not set", ...share(students.filter((s) => s.group === group)) }));

  return {
    totals: { ...share(students), teams: teams.length, teamsMentored: teams.filter(hasMentor).length },
    stages: [
      { label: "Locked", value: teams.filter((t) => t.lockedAt).length },
      { label: "Has a mentor", value: teams.filter(hasMentor).length },
      { label: "Topic approved", value: teams.filter((t) => t.topics.length).length },
      ...REVIEWS.map((number) => ({ label: `${reviewName(number)} completed`, value: teams.filter((t) => t.reviews.some((r) => r.number === number)).length })),
    ],
    reviews,
    capacity: cycle.mentorCapacity,
    // The department's other mentors have nothing to do with this batch.
    mentors: mentors
      .filter((m) => m.published || m.taken)
      .map(({ id, name, taken, first, declined }) => ({ id, name, taken, first, declined }))
      .sort((a, b) => b.taken - a.taken || a.name.localeCompare(b.name)),
    classes,
    domains: domains
      .filter((d) => d._count.teams)
      .map((d) => ({ name: d.name, teams: d._count.teams }))
      .sort((a, b) => b.teams - a.teams),
  };
}
