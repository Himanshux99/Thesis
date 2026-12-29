"use client";

import { useState } from "react";
import { CHECK_ROW } from "@/components/blocks";
import { Input } from "@/components/ui/input";

export function PublishedMentors({ mentors }: { mentors: { id: string; name: string; published: boolean }[] }) {
  const [picked, setPicked] = useState(() => new Set(mentors.filter((m) => m.published).map((m) => m.id)));
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = mentors.filter((m) => m.name.toLowerCase().includes(needle));
  const on = shown.filter((m) => picked.has(m.id)).length;
  const set = (ids: string[], checked: boolean) =>
    setPicked((old) => {
      const next = new Set(old);
      for (const id of ids) checked ? next.add(id) : next.delete(id);
      return next;
    });

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Published mentors</legend>
      {!mentors.length ? (
        <p className="text-muted-foreground">No mentors yet. Add them under Users.</p>
      ) : (
        <>
          {/* No name, so it is not sent; Enter must not save the settings. */}
          <Input type="search" aria-label="Search mentors" placeholder="Search mentors" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className={CHECK_ROW}>
              <input
                type="checkbox"
                className="size-4 shrink-0"
                disabled={!shown.length}
                checked={on > 0 && on === shown.length}
                ref={(box) => {
                  if (box) box.indeterminate = on > 0 && on < shown.length;
                }}
                onChange={(e) => set(shown.map((m) => m.id), e.target.checked)}
              />
              {needle ? "Select all matches" : "Select all"}
            </label>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {picked.size} of {mentors.length} selected
            </p>
          </div>
          {!shown.length && <p className="text-sm text-muted-foreground">No mentor matches that search.</p>}
          {/* Hidden, not removed, so a search never drops a tick from what gets saved. */}
          <div className="grid max-h-64 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2 lg:grid-cols-3">
            {mentors.map((m) => (
              <label key={m.id} className={shown.includes(m) ? CHECK_ROW : "hidden"}>
                <input type="checkbox" name="mentorIds[]" value={m.id} checked={picked.has(m.id)} onChange={(e) => set([m.id], e.target.checked)} className="size-4 shrink-0" />
                <span className="min-w-0 break-words">{m.name}</span>
              </label>
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}
