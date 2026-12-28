"use client";

import { Dialog } from "@base-ui/react/dialog";
import { BookOpenIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";

// One topic over the whole screen, so it can be read without the rest of the page.
export function TopicDialog({ title, children }: { title: string; children: React.ReactNode }) {
  const hydrated = useHydrated();
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button variant="outline" disabled={!hydrated} className="w-full sm:w-auto sm:self-start" />}>
        <BookOpenIcon aria-hidden="true" />
        Read more
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Popup data-testid={`topic-full-${title}`} className="fixed inset-0 z-40 overflow-y-auto bg-canvas text-foreground">
          <div className="sticky top-0 z-10 border-b bg-white">
            <div className="mx-auto flex max-w-3xl items-start justify-between gap-3 px-4 py-3">
              <Dialog.Title className="min-w-0 text-xl font-medium tracking-tight break-words">{title}</Dialog.Title>
              <Dialog.Close render={<Button variant="outline" size="sm" />}>
                <XIcon aria-hidden="true" />
                Close
              </Dialog.Close>
            </div>
          </div>
          <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5 pb-12">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
