"use client";

import { useState } from "react";
import { ClassFields } from "@/components/details-fields";
import { useHydrated } from "@/components/use-hydrated";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { authClient } from "@/lib/auth-client";
import type { Divisions } from "@/modules/workflow/divisions";

type Department = { id: string; code: string; cycles: { id: string; name: string; divisions: Divisions }[] };
type Preset = { departmentId: string; cycleId: string } | null;

export function SignupForm({ departments, next, preset }: { departments: Department[]; next: string; preset: Preset }) {
  const hydrated = useHydrated();
  const [departmentId, setDepartmentId] = useState(preset?.departmentId ?? departments[0]?.id ?? "");
  const department = departments.find((d) => d.id === departmentId);
  const batches = department?.cycles ?? [];
  const [picked, setPicked] = useState(preset?.cycleId ?? "");
  const batch = batches.length === 1 ? batches[0] : batches.find((b) => b.id === picked);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) {
        const { error } = await authClient.signIn.email({ email: body.email, password: body.password });
        return window.location.assign(error ? "/login" : next);
      }
      setError((await response.json().catch(() => null))?.error ?? "Could not sign up");
    } catch {
      setError("Could not reach the server");
    }
    setSending(false);
  }

  return (
    <form method="post" onSubmit={submit} className="flex flex-col gap-3">
      <Label htmlFor="name">Full name</Label>
      <Input id="name" name="name" placeholder="First name and surname" autoComplete="name" required maxLength={100} />
      <Label htmlFor="email">College email</Label>
      <Input id="email" name="email" type="email" placeholder="yourname@vit.edu.in" autoComplete="username" required pattern=".+@vit\.edu\.in" title="Use your @vit.edu.in address" />
      <Label htmlFor="password">Password</Label>
      <Input id="password" name="password" type="password" placeholder="At least 8 characters" autoComplete="new-password" required minLength={8} maxLength={128} />
      <Label htmlFor="departmentId">Department</Label>
      <NativeSelect id="departmentId" name="departmentId" required value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
        {departments.map((d) => (
          <NativeSelectOption key={d.id} value={d.id}>
            {d.code}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Label htmlFor="cycleId">Batch</Label>
      <NativeSelect
        id="cycleId"
        name="cycleId"
        required
        value={batch?.id ?? ""}
        onChange={(e) => setPicked(e.target.value)}
      >
        <NativeSelectOption value="" disabled>
          Choose your batch
        </NativeSelectOption>
        {batches.map((b) => (
          <NativeSelectOption key={b.id} value={b.id}>
            {b.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <ClassFields key={batch?.id} id="signup" table={batch?.divisions ?? {}} />
      <Label htmlFor="rollNumber">Roll number</Label>
      <Input id="rollNumber" name="rollNumber" placeholder="Your roll number" required maxLength={20} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={!hydrated || !departments.length} pending={sending} className="mt-2">
        Create account
      </Button>
    </form>
  );
}
