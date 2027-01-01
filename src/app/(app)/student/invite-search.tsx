"use client";

import { jsonHeaders } from "@/lib/json-headers";
import { useEffect, useState } from "react";
import { ApiForm } from "@/components/api-form";
import { SearchBox } from "@/components/live-search";
import { useHydrated } from "@/components/use-hydrated";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type Student = { name: string; email: string; rollNumber: string | null; inTeam: boolean };

const Sent = () => (
  <Button variant="outline" disabled className="w-full sm:w-auto sm:self-start">
    Invite sent
  </Button>
);

export function InviteSearch({ invited }: { invited: string[] }) {
  const hydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [answer, setResult] = useState<{ query: string; more: boolean; students: Student[] }>();
  const [failed, setFailed] = useState<{ query: string; message: string }>();
  const wanted = query.trim().toLowerCase();
  const [expanded, setExpanded] = useState(""); // the text "See more" was pressed for
  const more = expanded === wanted;

  // Searches once typing pauses; a reply to an older search is ignored.
  // Not aborted: Next's dev overlay reported the AbortError as a crash.
  useEffect(() => {
    if (wanted.length < 3) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/teams/search", {
          method: "POST",
          headers: jsonHeaders(),
          body: JSON.stringify({ query: wanted, more }),
        });
        const data = await response.json();
        if (stale) return;
        if (response.ok) setResult({ query: wanted, more, students: data.students });
        setFailed(response.ok ? undefined : { query: wanted, message: data.error });
      } catch {
        if (!stale) setFailed({ query: wanted, message: "Could not reach the server" });
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      stale = true;
    };
  }, [wanted, more]);

  // Only what answers the text now in the box.
  const result = answer?.query === wanted ? answer : undefined;
  const error = failed?.query === wanted ? failed.message : "";
  const searching = wanted.length >= 3 && !result && !error;

  // No account matched a full college address: it can still be invited.
  const unknown = result && /^[^@\s]+@vit\.edu\.in$/.test(result.query) && !result.students.some((s) => s.email === result.query);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor="query">Invite by name, email or roll number</Label>
        <SearchBox id="query" placeholder="At least 3 characters" value={query} onValue={setQuery} disabled={!hydrated} maxLength={100} />
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {searching && "Searching..."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && !result.students.length && !unknown && <p className="text-sm">No student matches.</p>}
      {!!result?.students.length && (
        <ul className="divide-y">
          {result.students.map((student) => (
            <li key={student.email} className="flex items-center justify-between gap-3 py-3">
              <p className="min-w-0 break-words text-sm">
                {student.name}, {student.email} {student.rollNumber}
              </p>
              {student.inTeam ? (
                <p className="shrink-0 text-sm text-muted-foreground">Already in a team</p>
              ) : invited.includes(student.email) ? (
                <Button variant="outline" size="sm" disabled className="w-24">
                  Invite sent
                </Button>
              ) : (
                <ApiForm url="/api/teams/invites" label="Invite" ariaLabel={`Invite ${student.name}`} done="Invite sent" variant="outline" compact className="w-24 shrink-0 [&>button]:w-full">
                  <input type="hidden" name="email" value={student.email} />
                </ApiForm>
              )}
            </li>
          ))}
        </ul>
      )}
      {result && !result.more && result.students.length === 5 && (
        <Button variant="ghost" onClick={() => setExpanded(wanted)} pending={more && !error} className="w-full sm:w-auto sm:self-start">
          See more
        </Button>
      )}
      {unknown && (
        <div className="flex flex-col gap-1">
          <p className="break-words text-sm">No student matches {result.query}. If they have no account yet, invite this address and it will wait for them.</p>
          {invited.includes(result.query) ? (
            <Sent />
          ) : (
            <ApiForm url="/api/teams/invites" label="Invite this email" done="Invite sent" variant="outline">
              <input type="hidden" name="email" value={result.query} />
            </ApiForm>
          )}
        </div>
      )}
    </div>
  );
}
