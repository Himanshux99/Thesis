"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";

// A button in the row's last column, opening a strip across the row below it.
export function RowActions({ label, open: initial, children }: { label: string; open: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <>
      <div>
        <Button variant="outline" size="sm" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {label}
        </Button>
      </div>
      <div id={id} hidden={!open} className="rounded-lg bg-[#f0f0f0] p-3 md:order-last md:col-span-full">
        {children}
      </div>
    </>
  );
}
