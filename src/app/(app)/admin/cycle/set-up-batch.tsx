"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";

// Picks the batch the same way the switcher does, then opens its setup.
export function SetUpBatch({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const hydrated = useHydrated();
  return (
    <Button
      size="sm"
      disabled={!hydrated}
      aria-label={`Set up ${name}`}
      onClick={() => {
        document.cookie = `batch=${id}; path=/; max-age=31536000; samesite=lax`;
        router.push("/admin/batch");
        router.refresh();
      }}
    >
      Set up
    </Button>
  );
}
