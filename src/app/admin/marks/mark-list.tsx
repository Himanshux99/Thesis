"use client";

import { useState } from "react";
import { Panel } from "@/components/blocks";
import { matches, SearchBox, useQuery } from "@/components/live-search";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type Team = {
  id: string;
  code: string;
  label: string;
  text: string;
  head: React.ReactNode;
  reviews: { number: string; completion: number; node: React.ReactNode }[];
};

export function MarkList({ initial, options, teams }: { initial: { q: string; review: string }; options: string[][]; teams: Team[] }) {
  const [query, setQuery] = useQuery(initial.q);
  const [only, setOnly] = useState(initial.review);
  const shown = teams
    .filter((t) => matches(t.text, query))
    .map((t) => ({ ...t, reviews: t.reviews.filter((r) => !only || r.number === only) }))
    .filter((t) => t.reviews.length);
  const evaluations = shown.flatMap((t) => t.reviews);
  const average = evaluations.length ? Math.round(evaluations.reduce((sum, r) => sum + r.completion, 0) / evaluations.length) : 0;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <SearchBox value={query} onValue={setQuery} className="min-w-48 flex-1" aria-label="Find marks" placeholder="Group, student, guide or title" />
        <NativeSelect value={only} onChange={(e) => setOnly(e.target.value)} aria-label="Review" className="w-auto">
          <NativeSelectOption value="">All reviews</NativeSelectOption>
          {options.map(([value, label]) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <p role="status" className="font-medium">
        {evaluations.length} evaluations, {shown.length} teams, average completion {average}%
      </p>
      {!shown.length && <p>Nothing matches.</p>}
      {shown.map((team) => (
        <Panel key={team.id} data-testid={`marks-${team.code}`} title={<span className="font-mono">{team.label}</span>}>
          {team.head}
          {team.reviews.map((r) => r.node)}
        </Panel>
      ))}
    </>
  );
}
