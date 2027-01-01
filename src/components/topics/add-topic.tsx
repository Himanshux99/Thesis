"use client";

import { Dialog } from "@base-ui/react/dialog";
import { PencilIcon, PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toasts } from "@/components/toaster";
import { SaveState, useUnsaved } from "@/components/unsaved";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useHydrated } from "@/components/use-hydrated";
import { FILE_TYPES } from "@/modules/files/rules";
import { TopicFields, type TopicText } from "./topic-fields";
import { fileError, post, uploadFile } from "./upload";

// With a draft, the same form carries on writing it.
export function AddTopic({ teamId, draft }: { teamId: string; draft?: TopicText & { id: string } }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const unsaved = useUnsaved();

  async function saveDraft(form: HTMLFormElement) {
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    const fields = { title: text("title"), description: text("description"), links: text("links") };
    if (!Object.values(fields).some((value) => value.trim())) return setError("Write something before saving a draft.");
    setError("");
    setSending(true);
    try {
      await post("/api/topics/drafts", { ...fields, teamId, ...(draft && { id: draft.id }) });
      toasts.add({ title: "Draft saved" });
      setOpen(false);
      router.refresh();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSending(false);
    }
  }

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
      const { id } = await post("/api/topics", { ...fields, teamId, ...(draft && { draftId: draft.id }) });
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
      <Dialog.Trigger render={<Button disabled={!hydrated} {...(draft && { variant: "outline" as const, size: "sm" as const })} />}>
        {draft ? <PencilIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
        {draft ? "Edit draft" : "Add topic"}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Popup data-editing className="fixed inset-x-2 bottom-2 z-50 mx-auto flex max-h-[calc(100dvh-1rem)] max-w-3xl flex-col gap-3 overflow-y-auto rounded-xl bg-popover p-5 text-popover-foreground shadow-xl sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2">
          <div className="flex items-center justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">{draft ? "Edit draft" : "Add a topic"}</Dialog.Title>
            <Dialog.Close aria-label="Close" render={<Button variant="ghost" size="sm" />}>
              <XIcon aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-sm text-muted-foreground">Your mentor reviews each topic. Three or more ideas are recommended.</Dialog.Description>
          <form {...unsaved.form} onSubmit={submit} className="flex flex-col gap-2">
            <TopicFields prefix="new" topic={draft} />
            <Label htmlFor="new-file">Attachment (optional, 10 MB or less, not kept in drafts)</Label>
            <Input id="new-file" name="file" type="file" accept={Object.keys(FILE_TYPES).join(",")} />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
              <SaveState dirty={unsaved.dirty} />
              <Button type="button" variant="outline" disabled={sending} onClick={(e) => saveDraft(e.currentTarget.form!)}>
                Save draft
              </Button>
              <Button type="submit" pending={sending}>
                Submit topic
              </Button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
