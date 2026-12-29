"use client";

import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useHydrated } from "./use-hydrated";

export function BatchSwitcher({
  batches,
  value,
  id = "batch",
  label = "Batch",
}: {
  batches: { id: string; name: string; active: boolean }[];
  value: string;
  id?: string;
  label?: string;
}) {
  const hydrated = useHydrated();
  const router = useRouter();
  const path = usePathname();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  function choose(id: string) {
    document.cookie = `batch=${id}; path=/; max-age=31536000; samesite=lax`;
    // Fetches the page's data again without reloading, so the sidebar stays.
    startTransition(() => {
      setShown(id);
      // A team's page belongs to one batch, so leave it.
      if (path.includes("/teams/")) router.push(`/${path.split("/")[1]}`);
      router.refresh();
    });
  }
  return (
    <div className="flex w-full flex-col gap-1">
      <Label htmlFor={id} className="px-1">{label}</Label>
      <NativeSelect id={id} value={shown} disabled={!hydrated || pending} onChange={(e) => choose(e.target.value)}>
        {batches.map((b) => (
          <NativeSelectOption key={b.id} value={b.id}>
            {b.name}
            {!b.active && " (closed)"}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
