"use client";

import { Trash2Icon } from "lucide-react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { jsonHeaders } from "@/lib/json-headers";
import { cn } from "@/lib/utils";
import { toasts } from "./toaster";
import { WordsTextarea, type WordsTextareaProps } from "./word-count";
import { SaveState, useUnsaved } from "./unsaved";
import { useHydrated } from "./use-hydrated";

// Posts its fields to an API as JSON, then reloads the page data. A name ending in [] becomes a list.
export function ApiForm({
  url,
  label,
  ariaLabel,
  confirm,
  done = "Saved",
  goTo,
  variant,
  compact,
  icon,
  disabled,
  className,
  bar,
  box,
  children,
}: {
  url: string;
  label: string;
  ariaLabel?: string; // when the visible label alone does not say which one
  confirm?: string;
  done?: string;
  goTo?: string; // where to go once it worked, when this page stops existing
  variant?: "default" | "outline" | "destructive" | "ghost" | "danger";
  compact?: boolean;
  icon?: boolean | React.ReactElement; // in place of the label, which still names the button; `true` is a dustbin
  disabled?: boolean;
  className?: string;
  bar?: React.ReactNode; // keeps the button, beside this, in reach at the foot of a long form
  box?: WordsTextareaProps; // the form's main textarea, which takes the button inside it
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [asking, setAsking] = useState<Record<string, unknown>>();
  const [refreshing, startRefresh] = useTransition();
  const unsaved = useUnsaved();
  const saves = /\bsave\b/i.test(label);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body: Record<string, unknown> = {};
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (name.endsWith("[]")) ((body[name.slice(0, -2)] ??= []) as unknown[]).push(value);
      else body[name] = value;
    }
    if (confirm) setAsking(body);
    else send(body);
  }

  async function send(body: Record<string, unknown>) {
    setSending(true);
    setError("");
    const sent = unsaved.read();
    try {
      const response = await fetch(url, { method: "POST", headers: jsonHeaders(), body: JSON.stringify(body) });
      if (response.ok) {
        toasts.add({ title: done });
        unsaved.markSaved(sent);
      }
      if (response.ok && goTo) return router.push(goTo);
      if (!response.ok) setError((await response.json().catch(() => null))?.error ?? "Something went wrong. Try again.");
      startRefresh(() => router.refresh());
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  const button = (
    <Button
      type="submit"
      aria-label={ariaLabel ?? (icon ? label : undefined)}
      title={icon ? label : undefined}
      variant={variant}
      size={compact || box ? "sm" : "default"}
      disabled={!hydrated || disabled}
      pending={sending || refreshing}
      className={cn(bar || box ? "shrink-0" : compact ? "self-start" : "w-full sm:w-auto sm:self-start", children && !compact && !bar && !box && "mt-1")}
    >
      {icon === true ? <Trash2Icon aria-hidden="true" /> : icon || label}
    </Button>
  );

  return (
    <form {...unsaved.form} method="post" onSubmit={submit} className={cn("flex flex-col gap-2", className)}>
      {children}
      {box ? (
        <WordsTextarea
          {...box}
          action={
            <>
              {saves && <SaveState dirty={unsaved.dirty} />}
              {button}
            </>
          }
        />
      ) : bar ? (
        <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-xl border border-white bg-white py-2.5 pr-2.5 pl-4 shadow-[0_8px_24px_-8px_#0003]">
          <div className="flex flex-col">
            {bar}
            {saves && <SaveState dirty={unsaved.dirty} />}
          </div>
          {button}
        </div>
) : saves ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {button}
          <SaveState dirty={unsaved.dirty} />
        </div>
      ) : (
        button
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {confirm && (
        <AlertDialog.Root open={!!asking} onOpenChange={(open) => !open && setAsking(undefined)}>
          <AlertDialog.Portal>
            <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-black/50" />
            <AlertDialog.Popup className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-sm flex-col gap-3 rounded-xl bg-popover p-5 text-popover-foreground shadow-xl sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2">
              <AlertDialog.Title className="text-lg font-semibold">{label}</AlertDialog.Title>
              <AlertDialog.Description className="text-sm break-words text-muted-foreground">{confirm}</AlertDialog.Description>
              <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <AlertDialog.Close render={<Button variant="outline" />}>Cancel</AlertDialog.Close>
                <Button
                  data-testid="confirm-yes"
                  onClick={() => {
                    send(asking!);
                    setAsking(undefined);
                  }}
                >
                  {label}
                </Button>
              </div>
            </AlertDialog.Popup>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      )}
    </form>
  );
}
