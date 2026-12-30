"use client";

import { useEffect, useState } from "react";
import { isStage, STAGES, type Stage } from "@/lib/sim-stages";

type Account = { email: string; name: string; role: string };
const ROLES = { super_admin: "Admin", mentor: "Mentors", student: "Students" };

export function DevSwitcher() {
  const [accounts, setAccounts] = useState<Account[]>();
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState<Stage | null>(null);

  useEffect(() => {
    const value = document.cookie.match(/(?:^|;\s*)sim=([^;]+)/)?.[1];
    setStage(isStage(value) ? value : null);
  }, []);

  async function load() {
    const response = await fetch("/api/dev/accounts");
    if (response.ok) setAccounts(await response.json());
    else setMessage("Could not load accounts.");
  }

  const signIn = (email: string) =>
    fetch("/api/dev/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });

  // Moves to another copy of the data, signed in as its admin. The cookie must be set before signing in.
  async function openStage(next: Stage | null) {
    setMessage("Switching...");
    document.cookie = `sim=${next ?? ""}; path=/; samesite=lax; max-age=${next ? 2_592_000 : 0}`;
    document.cookie = "batch=; path=/; max-age=0";
    const response = await signIn("admin@vit.edu.in");
    // The normal data may have no such admin; the site then asks for a login.
    if (response.ok || !next) return window.location.assign("/");
    setStage(next);
    setAccounts(undefined);
    setMessage(`${STAGES[next]} is not seeded. Run: npx tsx prisma/simulate.ts ${next}`);
  }

  async function switchTo(email: string) {
    setMessage("Switching...");
    const response = await signIn(email);
    if (response.ok) window.location.assign("/");
    else setMessage(`Could not log in as ${email}. It must use SEED_PASSWORD.`);
  }

  return (
    <details className="fixed right-3 bottom-3 z-30 flex flex-col items-end" onToggle={(e) => e.currentTarget.open && !accounts && load()}>
      <summary className="ml-auto w-fit cursor-pointer list-none rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg">
        {stage ? `Dev: ${STAGES[stage]} data` : "Dev: switch account"}
      </summary>
      <div className="mt-2 max-h-[60dvh] w-72 overflow-y-auto rounded-xl bg-popover p-2 text-sm text-popover-foreground shadow-xl ring-1 ring-foreground/10">
        <div role="group" aria-label="Data" className="flex flex-wrap gap-1 border-b border-foreground/10 p-1 pb-2">
          {[null, ...(Object.keys(STAGES) as Stage[])].map((s) => (
            <button
              key={s ?? "normal"}
              type="button"
              aria-pressed={stage === s}
              onClick={() => openStage(s)}
              className="cursor-pointer rounded-full px-3 py-1 text-xs font-medium ring-1 ring-foreground/15 hover:bg-muted aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {s ? STAGES[s] : "Normal"}
            </button>
          ))}
        </div>
        {message && (
          <p role="status" className="p-2 font-medium">
            {message}
          </p>
        )}
        {!accounts && !message && <p className="p-2 text-muted-foreground">Loading...</p>}
        {accounts &&
          Object.entries(ROLES).map(([role, title]) => (
            <div key={role}>
              <p className="px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground">{title}</p>
              {accounts
                .filter((a) => a.role === role)
                .map((a) => (
                  <button key={a.email} type="button" onClick={() => switchTo(a.email)} className="block w-full cursor-pointer rounded-lg px-2 py-1.5 text-left hover:bg-muted">
                    <span className="block font-medium break-words">{a.name}</span>
                    <span className="block text-xs break-all text-muted-foreground">{a.email}</span>
                  </button>
                ))}
            </div>
          ))}
      </div>
    </details>
  );
}
