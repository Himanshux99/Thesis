"use client";

import { useState } from "react";
import { InputGroup, InputGroupAddon, InputGroupText, InputGroupTextarea } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";
import { countWords, ENTRY_WORDS, tooLong } from "@/lib/words";

export function WordCount({ id, text, max }: { id: string; text: string; max: number }) {
  const words = countWords(text);
  return (
    <InputGroupText id={id} className={cn("text-xs tabular-nums", words > max && "font-medium text-destructive")}>
      {words}/{max} words
    </InputGroupText>
  );
}

export type WordsTextareaProps = Omit<React.ComponentProps<typeof InputGroupTextarea>, "onChange" | "defaultValue"> & { id: string; defaultValue?: string };

// A textarea with its word count, and its button, inside the box. The browser will not submit it over the limit.
export function WordsTextarea({ id, defaultValue = "", action, ...props }: WordsTextareaProps & { action?: React.ReactNode }) {
  const [text, setText] = useState(defaultValue);
  return (
    <InputGroup className="bg-white">
      <InputGroupTextarea {...props} id={id} aria-describedby={`${id}-words`} ref={(box) => box?.setCustomValidity(tooLong(text, ENTRY_WORDS))} value={text} onChange={(e) => setText(e.target.value)} />
      <InputGroupAddon align="block-end" className="flex-wrap justify-between">
        <WordCount id={`${id}-words`} text={text} max={ENTRY_WORDS} />
        {action && <div className="ml-auto flex flex-wrap items-center justify-end gap-3">{action}</div>}
      </InputGroupAddon>
    </InputGroup>
  );
}
