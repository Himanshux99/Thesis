"use client";

import { useCallback, useRef, useState } from "react";

// Says whether a form differs from what it showed when it loaded or was last saved.
export function useUnsaved() {
  const ref = useRef<HTMLFormElement>(null);
  const saved = useRef("");
  const [dirty, setDirty] = useState(false);
  const read = useCallback(
    () => (ref.current ? JSON.stringify([...new FormData(ref.current)].map(([name, value]) => [name, typeof value === "string" ? value : value.name])) : ""),
    [],
  );
  // Runs when the form appears, which for one in a dialog is each time it opens.
  const attach = useCallback(
    (node: HTMLFormElement | null) => {
      ref.current = node;
      if (!node) return;
      saved.current = read();
      setDirty(false);
    },
    [read],
  );
  // Deferred: a click can change hidden fields only once React has redrawn them.
  const check = () => void setTimeout(() => ref.current && setDirty(read() !== saved.current));
  return {
    dirty,
    read,
    markSaved(sent: string) {
      saved.current = sent;
      check();
    },
    form: { ref: attach, onInput: check, onChange: check, onClick: check, onKeyUp: check },
  };
}

export function SaveState({ dirty }: { dirty: boolean }) {
  return (
    <span role="status" className={dirty ? "text-sm font-medium text-amber-700" : "text-sm text-muted-foreground"}>
      {dirty ? "● Unsaved changes" : "✓ No unsaved changes"}
    </span>
  );
}
