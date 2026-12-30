"use client";

import { ChevronRightIcon } from "lucide-react";
import { Fragment, useState } from "react";
import { SURFACE } from "@/components/blocks";
import { matches, SearchBox, useQuery } from "@/components/live-search";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";

type Review = { number: string; name: string; categories: { name: string; max: number }[] };
type Member = { id: string; name: string; roll: string; division: string };
type TeamReview = { number: string; completion: number; evaluated: string; details: string[]; marks: Record<string, Record<string, number>> };
type Team = { id: string; code: string; label: string; guide: string; title: string; members: Member[]; reviews: TeamReview[] };
type Filters = { q: string; review: string; division: string };

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const CELL = "px-3 py-2.5 align-top max-lg:flex max-lg:gap-2.5 max-lg:px-2 max-lg:py-0.5";
// Each review keeps one colour in its column and its card, so they are told apart at a glance.
const TINTS: Record<string, { fill: string; ink: string }> = {
  "1": { fill: "bg-[#eaf2ff]", ink: "text-[#164f9f]" },
  "2": { fill: "bg-[#f2eefd]", ink: "text-[#4a349b]" },
  "3": { fill: "bg-[#e6f6f2]", ink: "text-[#0d5c52]" },
};

// The column name, repeated beside each value once the table is stacked on a small screen.
function Label({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="w-[120px] shrink-0 text-muted-foreground lg:hidden">
      {children}
    </span>
  );
}

// Not marked and not reviewed are words, so neither reads as a zero.
function score(review: TeamReview | undefined, memberId: string, category?: string) {
  if (!review) return <span className="text-muted-foreground">Not reviewed</span>;
  const marks = review.marks[memberId];
  if (!marks) return <span className="text-muted-foreground">Not marked</span>;
  return category ? (marks[category] ?? 0) : sum(Object.values(marks));
}

export function MarkList({ initial, reviews, teams }: { initial: Filters; reviews: Review[]; teams: Team[] }) {
  const [query, setQuery] = useQuery(initial.q);
  const [filter, setFilter] = useState(initial);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const pick = (key: "review" | "division") => (event: React.ChangeEvent<HTMLSelectElement>) => {
    const { value } = event.target;
    setFilter((old) => ({ ...old, [key]: value }));
    const url = new URL(window.location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(null, "", url);
  };

  const only = reviews.find((r) => r.number === filter.review);
  const divisions = [...new Set(teams.flatMap((t) => t.members.map((m) => m.division)).filter(Boolean))].sort();
  const shown = teams
    .filter((t) => !only || t.reviews.some((r) => r.number === only.number))
    .map((t) => ({
      ...t,
      members: t.members.filter(
        (m) =>
          matches(`${m.name} ${m.roll} ${t.label} ${t.code} ${t.guide} ${t.title}`, query) && (!filter.division || m.division === filter.division),
      ),
    }))
    .filter((t) => t.members.length);
  const students = sum(shown.map((t) => t.members.length));
  // Averaged per team review, so a bigger team does not count for more.
  const completions = shown.flatMap((t) => t.reviews.filter((r) => !only || r.number === only.number).map((r) => r.completion));
  const average = completions.length ? Math.round(sum(completions) / completions.length) : 0;

  // One total per review, or one review split into its categories.
  const columns = only
    ? [
        ...only.categories.map((c) => ({ head: c.name, max: c.max, review: only.number, category: c.name as string | undefined })),
        { head: "Total", max: sum(only.categories.map((c) => c.max)), review: only.number, category: undefined },
      ]
    : reviews.map((r) => ({ head: r.name, max: sum(r.categories.map((c) => c.max)), review: r.number, category: undefined }));
  const totals = columns.filter((c) => !c.category);
  const leading = 3 + columns.length - totals.length;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <SearchBox value={query} onValue={setQuery} className="min-w-48 flex-1" aria-label="Find marks" placeholder="Student, roll number, group, guide or title" />
        {[
          { key: "review" as const, label: "Review", options: [["", "All reviews"], ...reviews.map((r) => [r.number, r.name])] },
          { key: "division" as const, label: "Division", options: [["", "All divisions"], ...divisions.map((d) => [d, d])] },
        ].map(({ key, label, options }) => (
          <NativeSelect key={key} value={filter[key]} onChange={pick(key)} aria-label={label} className="w-full sm:w-auto">
            {options.map(([value, text]) => (
              <NativeSelectOption key={value} value={value}>
                {text}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ))}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {students} {students === 1 ? "student" : "students"}, {shown.length} {shown.length === 1 ? "team" : "teams"}, average completion {average}%
      </p>
      {!shown.length ? (
        <p>Nobody matches. Try part of a name or roll number, or choose all reviews and divisions.</p>
      ) : (
        <div className={cn(SURFACE, "min-w-0 max-xl:overflow-x-auto")}>
          <table className="w-full text-left text-[13.5px] max-lg:block">
            <thead className="max-lg:sr-only xl:sticky xl:-top-[22px] xl:z-10">
              <tr>
                {["Student", "Roll number", "Division"].map((name) => (
                  <th key={name} scope="col" className="bg-card px-3 py-2.5 align-bottom font-medium">
                    {name}
                  </th>
                ))}
                {columns.map((c) => (
                  <th key={c.head} scope="col" className={cn("px-3 py-2.5 text-right align-bottom font-semibold", TINTS[c.review].fill, TINTS[c.review].ink)}>
                    {c.head} <span className="block font-normal text-muted-foreground">out of {c.max}</span>
                  </th>
                ))}
              </tr>
            </thead>
            {shown.map((team) => (
              <tbody key={team.id} data-testid={`marks-${team.code}`} className="border-t max-lg:block">
                <tr className="bg-muted max-lg:block max-lg:p-3">
                  <th scope="rowgroup" colSpan={leading} className="px-3 py-2.5 align-top font-normal break-words max-lg:block max-lg:p-0">
                    <span className="mr-3 font-mono font-semibold">{team.label}</span>
                    <span className="mr-3 font-medium">{team.title === "none" ? "No approved title" : team.title}</span>
                    <span className="text-muted-foreground">Guide: {team.guide}</span>
                  </th>
                  {totals.map((c) => {
                    const review = team.reviews.find((r) => r.number === c.review);
                    return (
                      <td key={c.head} className={cn(CELL, "text-right text-muted-foreground tabular-nums max-lg:text-left", TINTS[c.review].fill, !review && "max-lg:hidden")}>
                        <Label>{only ? "Completion" : c.head}</Label>
                        {review && <span>{review.completion}% complete</span>}
                      </td>
                    );
                  })}
                </tr>
                {team.members.map((m) => {
                  // A search that narrows to one student shows everything about them straight away.
                  const open = toggled[m.id] ?? students === 1;
                  return (
                    <Fragment key={m.id}>
                      <tr className="border-t max-lg:block max-lg:p-3">
                        <td className="px-3 py-2 align-top max-lg:block max-lg:p-0">
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => setToggled((old) => ({ ...old, [m.id]: !open }))}
                            className="flex cursor-pointer items-center gap-1.5 text-left font-medium break-words hover:underline"
                          >
                            <ChevronRightIcon aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
                            {m.name}
                          </button>
                        </td>
                        <td className={cn(CELL, "tabular-nums", !m.roll && "max-lg:hidden")}>
                          <Label>Roll number</Label>
                          {m.roll}
                        </td>
                        <td className={cn(CELL, !m.division && "max-lg:hidden")}>
                          <Label>Division</Label>
                          {m.division}
                        </td>
                        {columns.map((c) => (
                          <td key={c.head} className={cn(CELL, "text-right tabular-nums max-lg:text-left", TINTS[c.review].fill, !c.category && "font-medium")}>
                            <Label>
                              {c.head} ({c.max})
                            </Label>
                            <span>{score(team.reviews.find((r) => r.number === c.review), m.id, c.category)}</span>
                          </td>
                        ))}
                      </tr>
                      {open && (
                        <tr className="max-lg:block">
                          <td colSpan={3 + columns.length} className="p-3 max-lg:block">
                            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                              {team.reviews
                                .filter((r) => !only || r.number === only.number)
                                .map((r) => {
                                  const { name, categories } = reviews.find((x) => x.number === r.number)!;
                                  return (
                                    <div key={r.number} className="min-w-0 overflow-hidden rounded-lg border bg-background break-words">
                                      <div className={cn("flex items-start justify-between gap-3 px-3 py-2.5", TINTS[r.number].fill)}>
                                        <div className="min-w-0">
                                          <p className={cn("text-[15px] font-semibold", TINTS[r.number].ink)}>{name}</p>
                                          <p className="text-muted-foreground">
                                            {r.completion}% complete{r.evaluated && `, evaluated ${r.evaluated}`}
                                          </p>
                                        </div>
                                        <p className="shrink-0 text-right text-[22px] leading-tight font-medium tabular-nums">
                                          {r.marks[m.id] ? (
                                            <>
                                              {score(r, m.id)}
                                              <span className="text-sm text-muted-foreground"> / {sum(categories.map((c) => c.max))}</span>
                                            </>
                                          ) : (
                                            <span className="text-sm">{score(r, m.id)}</span>
                                          )}
                                        </p>
                                      </div>
                                      <div className="px-3 pb-3">
                                        <dl className="mb-2 divide-y">
                                          {categories.map((c) => (
                                            <div key={c.name} className="flex justify-between gap-3 py-1">
                                              <dt className="min-w-0">{c.name}</dt>
                                              <dd className="shrink-0 tabular-nums">
                                                {score(r, m.id, c.name)}
                                                {r.marks[m.id] && ` / ${c.max}`}
                                              </dd>
                                            </div>
                                          ))}
                                        </dl>
                                        {r.details.map((line) => (
                                          <p key={line} className="text-muted-foreground">
                                            {line}
                                          </p>
                                        ))}
                                      </div>
                                    </div>
                                  );
                                })}
                              {!team.reviews.length && <p>No review is completed for this team yet.</p>}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </>
  );
}
