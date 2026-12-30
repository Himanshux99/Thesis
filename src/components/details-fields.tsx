"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { Divisions } from "@/modules/workflow/divisions";

// A value the batch does not offer (say after a promotion) shows as unchosen, so it is never changed silently.
export function ClassFields({ id, table, branch, division }: { id: string; table: Divisions; branch?: string | null; division?: string | null }) {
  const branches = Object.keys(table).filter((b) => table[b].length);
  const [chosen, setChosen] = useState(branch && branches.includes(branch) ? branch : branches.length === 1 ? branches[0] : "");
  const divisions = table[chosen] ?? [];
  return (
    <>
      <Label htmlFor={`branch-${id}`}>Branch</Label>
      <NativeSelect id={`branch-${id}`} name="branch" required value={chosen} onChange={(e) => setChosen(e.target.value)}>
        <NativeSelectOption value="" disabled>
          {branches.length ? "Choose your branch" : "No branches set up yet"}
        </NativeSelectOption>
        {branches.map((b) => (
          <NativeSelectOption key={b} value={b}>
            {b}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Label htmlFor={`division-${id}`}>Division</Label>
      <NativeSelect key={chosen} id={`division-${id}`} name="division" required defaultValue={division && divisions.includes(division) ? division : ""}>
        <NativeSelectOption value="" disabled>
          Choose your division
        </NativeSelectOption>
        {divisions.map((d) => (
          <NativeSelectOption key={d} value={d}>
            {d}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </>
  );
}

export function DetailsFields({
  id,
  table,
  branch,
  division,
  rollNumber,
}: {
  id: string;
  table: Divisions;
  branch: string | null;
  division: string | null;
  rollNumber: string | null;
}) {
  return (
    <>
      <ClassFields id={id} table={table} branch={branch} division={division} />
      <Label htmlFor={`roll-${id}`}>Roll number</Label>
      <Input id={`roll-${id}`} name="rollNumber" placeholder="Your roll number" required maxLength={20} defaultValue={rollNumber ?? ""} />
    </>
  );
}
