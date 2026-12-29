"use client";

import { Tabs } from "@base-ui/react/tabs";
import { CheckIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

// Every panel stays mounted, so switching tabs keeps what was typed.
export function TeamTabs({ tabs, initial }: { tabs: { label: string; anchor?: string; done: boolean; content: React.ReactNode }[]; initial: string }) {
  const [value, setValue] = useState(initial);
  // A link to #review-2 opens that tab. The server never sees the hash, so it is read here.
  useEffect(() => {
    const linked = tabs.find((t) => t.anchor && `#${t.anchor}` === window.location.hash);
    if (linked) setValue(linked.label);
    // Only on arrival: a later refresh must not move someone off the tab they chose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Tabs.Root value={value} onValueChange={setValue} className="flex flex-col gap-4 md:gap-6">
      <Tabs.List className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-muted p-1">
        {tabs.map(({ label, done }) => (
          <Tabs.Tab
            key={label}
            value={label}
            className={cn(
              "flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-transparent px-1 text-[13px] data-active:font-medium data-active:shadow-lift sm:text-sm",
              // The tick says it too, for anyone who cannot tell the colours apart.
              done ? "bg-success/15 text-success data-active:border-success" : "text-muted-foreground data-active:bg-white data-active:text-foreground",
            )}
          >
            {done && <CheckIcon className="size-3.5 shrink-0" aria-hidden="true" />}
            {label}
            {done && <span className="sr-only">done</span>}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {tabs.map(({ label, content }) => (
        <Tabs.Panel key={label} value={label} keepMounted className="flex flex-col gap-4 md:gap-6 data-[hidden]:hidden">
          {content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}
