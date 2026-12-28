"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useHydrated } from "@/components/use-hydrated";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

// Applies on choice; dropping the rest of the address also drops any team preview.
export function DivisionFilter({ value, divisions }: { value: string; divisions: string[] }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [pending, start] = useTransition();
  return (
    <div className="flex max-w-sm flex-col gap-2" aria-busy={pending}>
      <Label htmlFor="division">Division</Label>
      <NativeSelect
        id="division"
        defaultValue={value}
        disabled={!hydrated}
        onChange={(e) => start(() => router.replace(e.target.value ? `?${new URLSearchParams({ division: e.target.value })}` : "/admin/students", { scroll: false }))}
      >
        <NativeSelectOption value="">All divisions</NativeSelectOption>
        {divisions.map((name) => (
          <NativeSelectOption key={name} value={name}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
