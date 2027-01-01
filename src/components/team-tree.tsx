"use client";

import { ChevronRightIcon, UsersRoundIcon } from "lucide-react";
import Link from "next/link";
import { use } from "react";
import { cn } from "@/lib/utils";

// The mentor's teams as a folder under "My teams", one click to any of them.
export function TeamTree({ teams, path }: { teams: Promise<{ id: string; name: string }[]>; path: string }) {
  const list = use(teams);
  if (!list.length) return null;
  return (
    <details open className="group ml-2.5">
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1.5 text-[13.5px] text-muted-foreground hover:bg-accent [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon className="size-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
        Teams ({list.length})
      </summary>
      <ul aria-label="Your teams" className="ml-3 flex flex-col gap-0.5 border-l border-input pl-2">
        {list.map((team) => {
          const href = `/mentor/teams/${team.id}`;
          return (
            <li key={team.id}>
              <Link
                href={href}
                aria-current={path === href ? "page" : undefined}
                className={cn(
                  "flex min-h-8 items-center gap-2 rounded-lg border border-transparent px-2 text-[13.5px]",
                  path === href ? "bg-white font-medium shadow-lift [&>svg]:text-brand" : "hover:bg-accent",
                )}
              >
                <UsersRoundIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{team.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
