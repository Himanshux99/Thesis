"use client";

import { PencilIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/components/use-hydrated";
import { Donut } from "./donut";

// A figure already given shows as a ring, and the slider opens only if it is wrong.
export function PercentSlider({ id, label, value }: { id: string; label: string; value?: number | null }) {
  const hydrated = useHydrated();
  const [percent, setPercent] = useState(value ?? 0);
  const [editing, setEditing] = useState(value == null);

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <input type="hidden" name="completion" value={percent} />
        <Donut percent={percent} />
        <p className="font-medium">{label}</p>
        <Button type="button" variant="outline" size="sm" title="Progress not correct? Change it here." disabled={!hydrated} onClick={() => setEditing(true)}>
          <PencilIcon aria-hidden="true" />
          Edit progress
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-3">
        <output htmlFor={id}>
          <Donut percent={percent} />
        </output>
        <input id={id} name="completion" type="range" min={0} max={100} value={percent} onChange={(e) => setPercent(Number(e.target.value))} className="h-8 min-w-0 flex-1 cursor-pointer accent-brand" />
      </div>
    </div>
  );
}
