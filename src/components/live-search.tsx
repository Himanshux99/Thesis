"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { SearchIcon } from "@/components/icons/search";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// The server renders every row; typing only chooses which are shown, so there is no wait.
export type Item = { key: string; text: string; node: React.ReactNode };

export function matches(text: string, query: string) {
  return text.toLowerCase().includes(query.trim().toLowerCase());
}

// The query stays in the address, so a reload or a shared link keeps it.
export function useQuery(initial: string) {
  const [query, setQuery] = useState(initial);
  // Filtering is instant; only the address waits until typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      if (query) url.searchParams.set("q", query);
      else url.searchParams.delete("q");
      if (url.href !== window.location.href) window.history.replaceState(null, "", url);
    }, 300);
    // Rewriting the address after a link is followed would cancel that navigation.
    const leaving = (e: MouseEvent) => (e.target as Element).closest("a") && clearTimeout(timer);
    document.addEventListener("click", leaving, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", leaving, true);
    };
  }, [query]);
  return [query, setQuery] as const;
}

export function SearchBox({ className, onValue, ...props }: React.ComponentProps<typeof Input> & { onValue: (value: string) => void }) {
  const icon = useRef<React.ComponentRef<typeof SearchIcon>>(null);
  return (
    <div role="search" className={cn("relative", className)}>
      <SearchIcon ref={icon} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        autoComplete="off"
        className="pl-9"
        onFocus={() => icon.current?.startAnimation()}
        onBlur={() => icon.current?.stopAnimation()}
        onChange={(e) => onValue(e.target.value)}
        {...props}
      />
    </div>
  );
}

const Search = createContext<{ query: string; setQuery: (value: string) => void }>({ query: "", setQuery: () => {} });

export function SearchProvider({ initial, children }: { initial: string; children: React.ReactNode }) {
  const [query, setQuery] = useQuery(initial);
  return <Search value={{ query, setQuery }}>{children}</Search>;
}

export function SearchInput(props: Omit<React.ComponentProps<typeof SearchBox>, "value" | "onValue">) {
  const { query, setQuery } = useContext(Search);
  return <SearchBox value={query} onValue={setQuery} {...props} />;
}

export function Matches({ items, className, empty }: { items: Item[]; className?: string; empty?: React.ReactNode }) {
  const { query } = useContext(Search);
  const shown = items.filter((item) => matches(item.text, query));
  if (!shown.length) return empty;
  return (
    <ul className={className}>
      {shown.map((item) => (
        <li key={item.key} className="min-w-0">
          {item.node}
        </li>
      ))}
    </ul>
  );
}

export function MatchCount({ items, noun }: { items: Item[]; noun: string }) {
  const { query } = useContext(Search);
  return (
    <p role="status" className="text-sm text-muted-foreground">
      {items.filter((item) => matches(item.text, query)).length} of {items.length} {noun}
    </p>
  );
}

export function WhenNotSearching({ children }: { children: React.ReactNode }) {
  return useContext(Search).query.trim() ? null : children;
}

// Two headed lists that share one query: what needs action, then the rest.
export function UrgentFirst({ urgent, rest, className }: { urgent: Item[]; rest: Item[]; className: string }) {
  const { query } = useContext(Search);
  const first = urgent.filter((item) => matches(item.text, query));
  const other = rest.filter((item) => matches(item.text, query));
  return (
    <>
      {query && !first.length && !other.length && <p role="status">No team matches.</p>}
      {first.length > 0 && <h2 className="font-semibold">Needs your action ({first.length})</h2>}
      {first.length > 0 && <Matches items={urgent} className={className} />}
      {other.length > 0 && <h2 className="pt-2 font-semibold">{first.length ? "Other teams" : "All teams"}</h2>}
      <Matches items={rest} className={className} />
    </>
  );
}
