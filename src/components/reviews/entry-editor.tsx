"use client";

import { PencilIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Initials } from "@/components/blocks";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";

// Whose entry it is, set apart from what they wrote.
export function MemberHeader({ name, children }: { name: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center gap-2.5 border-b bg-[#f4f4f4] px-4 py-2">
      <Initials name={name} className="size-7 text-[11px]" />
      <p className="min-w-0 flex-1 font-semibold break-words">{name}</p>
      {children}
    </div>
  );
}

// A saved entry reads as done; its form opens only from the pencil. Key it by the text, so saving closes it.
export function EntryEditor({ name, text, children }: { name: string; text: string; children: React.ReactNode }) {
  const hydrated = useHydrated();
  const [editing, setEditing] = useState(false);
  const label = editing ? `Cancel editing ${name}'s contribution` : `Edit ${name}'s contribution`;
  return (
    <>
      <MemberHeader name={name}>
        <Button variant="outline" size="sm" aria-label={label} title={label} disabled={!hydrated} onClick={() => setEditing(!editing)}>
          {editing ? <XIcon aria-hidden="true" /> : <PencilIcon aria-hidden="true" />}
        </Button>
      </MemberHeader>
      <div className="px-4 py-3">{editing ? children : <p className="break-words whitespace-pre-wrap">{text}</p>}</div>
    </>
  );
}
