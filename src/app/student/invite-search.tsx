"use client";

import { jsonHeaders } from "@/lib/json-headers";
import { useEffect, useState } from "react";
import { ApiForm } from "@/components/api-form";
import { useHydrated } from "@/components/use-hydrated";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Student = { name: string; email: string; rollNumber: string | null };

const Sent = () => (
  <Button variant="outline" disabled className="w-full sm:w-auto sm:self-start">
    Invite sent
  </Button>
);

export function InviteSearch({ invited }: { invited: string[] }) {
  const hydrated = useHydrated();
  const [query, setQuery] = useState("");
  const [answer, setResult] = useState<{ query: string; students: Student[] }>();
  const [failed, setFailed] = useState<{ query: string; message: string }>();
  const wanted = query.trim().toLowerCase();

  // Searches once typing pauses; a newer keystroke cancels the older request, so a late reply never wins.
  useEffect(() => {
    if (wanted.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/teams/search", {
          method: "POST",
          headers: jsonHeaders(),
          body: JSON.stringify({ query: wanted }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (response.ok) setResult({ query: wanted, students: data.students });
        setFailed(response.ok ? undefined : { query: wanted, message: data.error });
      } catch {
        if (!controller.signal.aborted) setFailed({ query: wanted, message: "Could not reach the server" });
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted]);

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
        <Input id="query" placeholder="At least 3 characters" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} disabled={!hydrated} maxLength={100} />
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {searching && "Searching..."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && !result.students.length && !unknown && <p className="text-sm">No available student matches.</p>}
      {result?.students.map((student) => (
        <div key={student.email} className="flex flex-col gap-1">
          <p className="break-words text-sm">
            {student.name}, {student.email} {student.rollNumber}
          </p>
          {invited.includes(student.email) ? (
            <Sent />
          ) : (
            <ApiForm url="/api/teams/invites" label={`Invite ${student.name}`} done="Invite sent" variant="outline">
              <input type="hidden" name="email" value={student.email} />
            </ApiForm>
          )}
        </div>
      ))}
      {unknown && (
        <div className="flex flex-col gap-1">
          <p className="break-words text-sm">No available student matches {result.query}. If they have no account yet, invite this address and it will wait for them.</p>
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
