"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { jsonHeaders } from "@/lib/json-headers";
import type { ImportResult } from "@/modules/users/import";
import { useHydrated } from "./use-hydrated";

// `ApiForm` cannot do this: it sends no files and shows nothing of the answer.
export function ImportForm({ role }: { role: "student" | "mentor" }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [result, setResult] = useState<ImportResult>();
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("file") as File;
    setResult(undefined);
    setError("");
    if (file.size > 500_000) return setError("That file is too large. Split it into smaller ones.");
    setSending(true);
    try {
      const response = await fetch("/api/admin/users/import", { method: "POST", headers: jsonHeaders(), body: JSON.stringify({ role, csv: await file.text() }) });
      const data = await response.json().catch(() => null);
      if (data?.errors) setResult(data);
      else setError(data?.error ?? "Something went wrong. Try again.");
      if (response.ok) {
        form.reset();
        router.refresh();
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-2">
      <Label htmlFor={`import-${role}`}>CSV file of {role}s</Label>
      <Input id={`import-${role}`} name="file" type="file" accept=".csv,text/csv" required />
      <Button type="submit" disabled={!hydrated} pending={sending} className="mt-1 w-full sm:w-auto sm:self-start">
        Import {role}s
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {result && (
        <div role={result.errors.length ? "alert" : "status"} data-testid={`import-${role}-result`} className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-lg bg-muted p-3 text-sm break-words">
          {result.errors.length ? (
            <>
              <p className="font-medium text-destructive">Nothing was imported. Fix these rows and try again.</p>
              <ul>
                {result.errors.map((e, i) => (
                  <li key={i}>
                    Row {e.row}: {e.reason}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p className="font-medium">
                Accounts created: {result.created}
                {role === "mentor" && `. Existing mentors added to this batch: ${result.added.length}`}. Skipped: {result.skipped.length}.
              </p>
              {result.added.length > 0 && <p>Added: {result.added.join(", ")}</p>}
              {result.skipped.length > 0 && <p>Already had an account: {result.skipped.join(", ")}</p>}
            </>
          )}
        </div>
      )}
    </form>
  );
}
