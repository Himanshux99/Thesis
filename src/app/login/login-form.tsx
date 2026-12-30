"use client";

import { useState } from "react";
import { useHydrated } from "@/components/use-hydrated";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

export function LoginForm({ next }: { next: string }) {
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Every account is on the college domain, so the part before the @ is enough.
    const typed = String(form.get("email")).trim();
    const email = typed.includes("@") ? typed : `${typed}@vit.edu.in`;
    setSending(true);
    setError("");
    const { error } = await authClient.signIn.email({ email, password: String(form.get("password")) });
    if (!error) return window.location.assign(next);
    setError(error.message ?? "Could not log in");
    setSending(false);
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-3">
      <Label htmlFor="email">Email</Label>
      <Input id="email" name="email" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="firstname.lastname" aria-describedby="email-hint" required />
      <p id="email-hint" className="text-xs text-muted-foreground">
        You can leave out @vit.edu.in.
      </p>
      <Label htmlFor="password">Password</Label>
      <Input id="password" name="password" type="password" placeholder="Your password" autoComplete="current-password" required />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={!hydrated} pending={sending} className="mt-2">
        Log in
      </Button>
    </form>
  );
}
