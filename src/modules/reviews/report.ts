import { toCsv } from "@/lib/csv";
import type { allMarks } from "@/modules/reviews";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

// One row per team member. What is not marked stays blank, so a spreadsheet does not average it as zero.
export function marksCsv({ marking, teams }: Awaited<ReturnType<typeof allMarks>>) {
  const reviews = REVIEWS.map((number) => ({ number, name: reviewName(number), categories: marking[`${number}` as const] }));
  const header = [
    "Group ID", "Team code", "Roll number", "Name", "Branch", "Division", "Guide", "Title",
    ...reviews.flatMap((r) => [
      ...r.categories.map((c) => `${r.name}: ${c.name} (${c.max})`),
      `${r.name} total (${sum(r.categories.map((c) => c.max))})`,
      `${r.name} completion %`,
    ]),
  ];
  const rows = teams.flatMap((team) =>
    [...team.members]
      .sort((a, b) => (a.user.rollNumber ?? "").localeCompare(b.user.rollNumber ?? "", undefined, { numeric: true }))
      .map(({ user }) => [
        team.groupId ?? "",
        team.code,
        user.rollNumber ?? "",
        user.name,
        user.branch ?? "",
        user.division ?? "",
        team.requests[0]?.mentor.name ?? "",
        team.topics[0]?.title ?? "",
        ...reviews.flatMap(({ number, categories }) => {
          const review = team.reviews.find((r) => r.number === number);
          const marks = review?.marks.find((m) => m.userId === user.id)?.marks as Record<string, number> | undefined;
          return [
            ...categories.map((c) => (marks ? String(marks[c.name] ?? 0) : "")),
            marks ? String(sum(Object.values(marks))) : "",
            review?.completion == null ? "" : String(review.completion),
          ];
        }),
      ]),
  );
  return toCsv([header, ...rows]);
}
