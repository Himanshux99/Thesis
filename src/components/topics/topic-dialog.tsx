"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ArrowDownIcon, BookOpenIcon, ClipboardCheckIcon, PencilIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/components/use-hydrated";
import { cn } from "@/lib/utils";

// One topic over the whole screen, so it can be read without the rest of the page.
// With a form, it can be edited there too; the reading view is put away meanwhile.
export function TopicDialog({
  title,
  lead,
  form,
  saved,
  respond,
  decide,
  children,
}: {
  title: string;
  lead: React.ReactNode; // shown while reading and while editing
  form?: React.ReactNode;
  saved: string; // the text as stored; editing ends once it changes
  respond?: boolean; // the mentor asked for changes, so editing is the main action
  decide?: boolean; // waiting for this viewer's decision, so opening it is the main action
  children: React.ReactNode;
}) {
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [editingFrom, setEditingFrom] = useState<string>();
  const editing = !!form && editingFrom === saved;

  function show(edit: boolean) {
    setEditingFrom(edit ? saved : undefined);
    setOpen(true);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className={cn("flex flex-col gap-2 sm:flex-row", decide && "sm:justify-end")}>
        <Button variant={decide ? "default" : "outline"} disabled={!hydrated} className="w-full sm:w-auto" onClick={() => show(false)}>
          {decide ? <ClipboardCheckIcon aria-hidden="true" /> : <BookOpenIcon aria-hidden="true" />}
          {decide ? "Review and take action" : "Read more"}
        </Button>
        {form && (
          <Button variant={respond ? "default" : "outline"} disabled={!hydrated} className={cn("w-full sm:w-auto", respond && "order-first")} onClick={() => show(true)}>
            <PencilIcon aria-hidden="true" />
            {respond ? "Respond to changes" : "Edit topic"}
          </Button>
        )}
      </div>
      <Dialog.Portal>
        <Dialog.Popup data-editing={editing || undefined} data-testid={`topic-full-${title}`} className="fixed inset-0 z-40 overflow-y-auto bg-canvas text-foreground">
          <div className="sticky top-0 z-10 border-b bg-white">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
              <Dialog.Title className="min-w-0 text-xl font-medium tracking-tight break-words">{title}</Dialog.Title>
              <div className="flex shrink-0 gap-2">
                {form && (
                  <Button variant="outline" onClick={() => show(!editing)}>
                    {!editing && <PencilIcon aria-hidden="true" />}
                    {editing ? "Cancel edit" : "Edit topic"}
                  </Button>
                )}
                <Dialog.Close render={<Button variant="outline" />}>
                  <XIcon aria-hidden="true" />
                  Close
                </Dialog.Close>
              </div>
            </div>
          </div>
          <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5 pb-12">
            {lead}
            {decide && (
              <div className="flex flex-col gap-2 rounded-lg bg-brand-soft p-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-medium">Read the topic, then approve, reject or ask for changes at the bottom.</p>
                <Button className="w-full shrink-0 sm:w-auto" onClick={() => document.getElementById("topic-decision")?.scrollIntoView({ behavior: "smooth" })}>
                  <ArrowDownIcon aria-hidden="true" />
                  Go to decision
                </Button>
              </div>
            )}
            {editing ? form : children}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
