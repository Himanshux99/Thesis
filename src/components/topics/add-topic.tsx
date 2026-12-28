"use client";

import { Dialog } from "@base-ui/react/dialog";
import { PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toasts } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/components/use-hydrated";
import { FILE_TYPES } from "@/modules/files/rules";
import { fileError, post, uploadFile } from "./upload";

export function AddTopic({ teamId, children }: { teamId: string; children: React.ReactNode }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { file, ...fields } = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string> & { file?: File };
    const attachment = file instanceof File && file.name ? file : null;
    // Checked first, so a bad file does not leave a topic behind without it.
    const problem = attachment ? fileError(attachment) : "";
    setError(problem);
    if (problem) return;
    setSending(true);
    try {
      const { id } = await post("/api/topics", { ...fields, teamId });
      try {
        if (attachment) await uploadFile(attachment, { teamId, topicId: id });
        toasts.add({ title: "Topic added" });
      } catch {
        // The topic is saved; sending the form again would add it twice.
        toasts.add({ title: "Topic added, but the file did not upload. Attach it from the topic." });
      }
      setOpen(false);
      router.refresh();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      disablePointerDismissal // a stray tap must not throw away what was typed
      onOpenChange={(next) => {
        if (sending) return;
        setError("");
        setOpen(next);
      }}
    >
      <Dialog.Trigger render={<Button disabled={!hydrated} />}>
        <PlusIcon aria-hidden="true" />
        Add topic
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Popup className="fixed inset-x-2 bottom-2 z-50 mx-auto flex max-h-[calc(100dvh-1rem)] max-w-lg flex-col gap-3 overflow-y-auto rounded-xl bg-popover p-5 text-popover-foreground shadow-xl sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2">
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">Add a topic</Dialog.Title>
            <Dialog.Close aria-label="Close" render={<Button variant="ghost" size="sm" />}>
              <XIcon aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-sm text-muted-foreground">Your mentor reviews each topic. Three or more ideas are recommended.</Dialog.Description>
          <form onSubmit={submit} className="flex flex-col gap-2">
            {children}
            <Label htmlFor="new-file">Attachment (optional, 10 MB or less)</Label>
            <Input id="new-file" name="file" type="file" accept={Object.keys(FILE_TYPES).join(",")} />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" pending={sending} className="mt-1 w-full sm:w-auto sm:self-end">
              Submit topic
            </Button>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
