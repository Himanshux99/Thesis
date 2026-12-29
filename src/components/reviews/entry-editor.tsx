"use client";

import { PencilIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";

// A saved entry reads as done; its form opens only from the pencil. Key it by the text, so saving closes it.
export function EntryEditor({ name, text, children }: { name: string; text: string; children: React.ReactNode }) {
  const hydrated = useHydrated();
  const [editing, setEditing] = useState(false);
  const label = editing ? `Cancel editing ${name}'s contribution` : `Edit ${name}'s contribution`;
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 break-words font-medium">{name}</p>
        <Button variant="outline" size="sm" aria-label={label} title={label} disabled={!hydrated} onClick={() => setEditing(!editing)}>
          {editing ? <XIcon aria-hidden="true" /> : <PencilIcon aria-hidden="true" />}
        </Button>
      </div>
      {editing ? children : <p className="break-words whitespace-pre-wrap">{text}</p>}
    </>
  );
}
