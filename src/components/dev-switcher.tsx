"use client";

import { useState } from "react";

type Account = { email: string; name: string; role: string };
const ROLES = { super_admin: "Admin", mentor: "Mentors", student: "Students" };

export function DevSwitcher() {
  const [accounts, setAccounts] = useState<Account[]>();
  const [message, setMessage] = useState("");

  async function load() {
    const response = await fetch("/api/dev/accounts");
    if (response.ok) setAccounts(await response.json());
    else setMessage("Could not load accounts.");
  }

  async function switchTo(email: string) {
    setMessage("Switching...");
    const response = await fetch("/api/dev/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
    if (response.ok) window.location.assign("/");
    else setMessage(`Could not log in as ${email}. It must use SEED_PASSWORD.`);
  }

  return (
    <details className="fixed right-3 bottom-3 z-30 flex flex-col items-end" onToggle={(e) => e.currentTarget.open && !accounts && load()}>
      <summary className="ml-auto w-fit cursor-pointer list-none rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-lg">
        Dev: switch account
      </summary>
      <div className="mt-2 max-h-[60dvh] w-72 overflow-y-auto rounded-xl bg-popover p-2 text-sm text-popover-foreground shadow-xl ring-1 ring-foreground/10">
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
