"use client";

import { useState } from "react";
import { ApiForm } from "@/components/api-form";
import { DetailsFields } from "@/components/details-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { Divisions } from "@/modules/workflow/divisions";

type Person = { id: string; name: string; email: string; role: string; cycleId: string | null; branch: string | null; division: string | null; rollNumber: string | null };

const ROLES: Record<string, string> = { student: "Student", mentor: "Mentor", super_admin: "Admin" };
const BECOMES: Record<string, string> = {
  student: "They lose mentor or admin access.",
  mentor: "They get mentor pages and lose anything else they had.",
  super_admin: "They can see and change everything in this department, including accounts.",
};

export function AccountForm({
  person,
  batches,
  current,
  self,
}: {
  person: Person;
  batches: { id: string; name: string; divisions: Divisions }[];
  current: string;
  self: boolean;
}) {
  const [role, setRole] = useState(person.role);
  const [batch, setBatch] = useState(person.cycleId ?? (batches.some((b) => b.id === current) ? current : ""));
  const chosen = batches.find((b) => b.id === batch);
  const own = batch === person.cycleId;
  // Their class stays selectable even if the batch has since dropped it, so saving a name changes nothing else.
  const table = { ...chosen?.divisions };
  if (own && person.branch && person.division) table[person.branch] = [...new Set([...(table[person.branch] ?? []), person.division])];

  return (
    <ApiForm
      url={`/api/admin/users/${person.id}`}
      label="Save account"
      done="Account saved"
      confirm={role === person.role ? undefined : `Change ${person.name} from ${ROLES[person.role]} to ${ROLES[role]}? ${BECOMES[role]} They are logged out.`}
    >
      <input type="hidden" name="action" value="account" />
      <Label htmlFor="name">Name</Label>
      <Input id="name" name="name" defaultValue={person.name} required maxLength={100} />
      <Label htmlFor="email">Email</Label>
      <Input id="email" name="email" type="email" defaultValue={person.email} required pattern=".+@vit\.edu\.in" />
      <Label htmlFor="role">Role</Label>
      <NativeSelect id="role" name={self ? undefined : "role"} value={role} onChange={(e) => setRole(e.target.value)} disabled={self}>
        {Object.entries(ROLES).map(([value, text]) => (
          <NativeSelectOption key={value} value={value}>
            {text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {/* A disabled select sends nothing. */}
      {self && <input type="hidden" name="role" value={role} />}
      {role === "student" && (
        <>
          <Label htmlFor="cycleId">Batch</Label>
          <NativeSelect id="cycleId" name="cycleId" value={batch} onChange={(e) => setBatch(e.target.value)} required>
            <NativeSelectOption value="" disabled>
              Choose a batch
            </NativeSelectOption>
            {batches.map((b) => (
              <NativeSelectOption key={b.id} value={b.id}>
                {b.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <DetailsFields key={batch} id={person.id} table={table} branch={person.branch} division={person.division} rollNumber={person.rollNumber} />
        </>
      )}
    </ApiForm>
  );
}
