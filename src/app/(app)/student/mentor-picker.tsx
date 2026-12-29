"use client";

import { useState } from "react";
import { ApiForm } from "@/components/api-form";
import { Status } from "@/components/blocks";
import { cn } from "@/lib/utils";

type Mentor = { id: string; name: string; domains: string[]; full: boolean };

// Click mentors in order of preference; clicking a chosen one takes it out and moves the rest up.
export function MentorPicker({ mentors, count, saved, until }: { mentors: Mentor[]; count: number; saved: string[]; until?: string }) {
  const [chosen, setChosen] = useState(() => saved.filter((id) => mentors.some((m) => m.id === id && !m.full)).slice(0, count));
  const toggle = (id: string) => setChosen((now) => (now.includes(id) ? now.filter((c) => c !== id) : [...now, id]));

  // Chosen mentors lead, in rank order; the rest keep their place (the sort is stable).
  const place = (id: string) => (chosen.includes(id) ? chosen.indexOf(id) : chosen.length);
  const ordered = [...mentors].sort((a, b) => place(a.id) - place(b.id));

  return (
    <ApiForm
      url="/api/teams/preferences"
      label="Save ranking"
      done="Ranking saved"
      disabled={chosen.length !== count}
      className="gap-3"
      bar={
        <p role="status" className="font-medium">
          {chosen.length} of {count} chosen
        </p>
      }
    >
      <p className="text-muted-foreground">
        Click {count} mentors in your order of preference. Your choices move to the top. Click one again to remove it. You can change this until {until ?? "allocation starts"}.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ordered.map((mentor) => {
          const rank = chosen.indexOf(mentor.id) + 1;
          return (
            <button
              key={mentor.id}
              type="button"
              aria-pressed={!!rank}
              disabled={!rank && (mentor.full || chosen.length >= count)}
              onClick={() => toggle(mentor.id)}
              className={cn(
                "flex min-w-0 cursor-pointer items-start gap-3 rounded-[10px] border border-white bg-white p-3.5 text-left shadow-soft transition-colors enabled:hover:border-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
                rank && "border-brand bg-[#f4f9ff] enabled:hover:border-brand",
              )}
            >
              <span
                className={cn(
                  "flex size-[30px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-sm font-semibold",
                  rank ? "border-brand bg-brand text-white" : "border-[#bdbdbd]",
                )}
              >
                {rank > 0 && (
                  <>
                    <span className="sr-only">Choice </span>
                    {rank}
                  </>
                )}
              </span>
              <span className="flex min-w-0 flex-col gap-1.5">
                <span className="font-medium break-words">{mentor.name}</span>
                <span className="flex flex-wrap gap-1">
                  {mentor.domains.map((d) => (
                    <Status key={d}>{d}</Status>
                  ))}
                  {!mentor.domains.length && <span className="text-xs text-muted-foreground">No expertise listed</span>}
                  {mentor.full && <Status tone="wait">Full</Status>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {chosen.map((id) => (
        <input key={id} type="hidden" name="mentorIds[]" value={id} />
      ))}
    </ApiForm>
  );
}
