"use client";

import { useState } from "react";
import { useHydrated } from "@/components/use-hydrated";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function PasswordForm() {
  const hydrated = useHydrated();
  const [result, setResult] = useState<{ ok: boolean; text: string }>();
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { current, next, again } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (next !== again) return setResult({ ok: false, text: "The new passwords do not match" });
    if (next === current) return setResult({ ok: false, text: "Choose a password different from the current one" });
    setSending(true);
    // Signs out other devices, in case someone else knew the old password.
    const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
    setSending(false);
    if (error) return setResult({ ok: false, text: error.message ?? "Could not change the password" });
    form.reset();
    setResult({ ok: true, text: "Password changed" });
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-2">
      <Label htmlFor="current">Current password</Label>
      <Input id="current" name="current" type="password" placeholder="Your password now" autoComplete="current-password" required />
      <Label htmlFor="next">New password</Label>
      <Input id="next" name="next" type="password" placeholder="At least 8 characters" autoComplete="new-password" required minLength={8} maxLength={128} />
      <Label htmlFor="again">Confirm new password</Label>
      <Input id="again" name="again" type="password" placeholder="Type the new password again" autoComplete="new-password" required minLength={8} maxLength={128} />
      <Button type="submit" disabled={!hydrated} pending={sending} className="mt-1 w-full sm:w-auto sm:self-start">
        Change password
      </Button>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-sm text-success" : "text-sm text-destructive"}>
          {result.text}
        </p>
      )}
    </form>
  );
}
