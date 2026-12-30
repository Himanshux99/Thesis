"use client";

import { SendHorizontalIcon } from "lucide-react";
import { jsonHeaders } from "@/lib/json-headers";
import { useCallback, useEffect, useRef, useState } from "react";
import { Initials } from "@/components/blocks";
import { useHydrated } from "@/components/use-hydrated";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Message = { id: string; body: string; createdAt: string; from: string; name: string; staff: "Mentor" | "Admin" | null; mine: boolean };

const call = (path: string, body: object) =>
  fetch(`/api/chat/${path}`, { method: "POST", headers: jsonHeaders(), body: JSON.stringify(body) });

// Addresses in a message become links; everything else stays text.
const linked = (body: string) =>
  body.split(/(https?:\/\/[^\s]+)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline">
        {part}
      </a>
    ) : (
      part
    ),
  );

const dayOf = (date: Date) => date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

function dayLabel(date: Date) {
  const now = new Date();
  if (dayOf(date) === dayOf(now)) return "Today";
  now.setDate(now.getDate() - 1);
  return dayOf(date) === dayOf(now) ? "Yesterday" : dayOf(date);
}

// Kept while moving between pages, so a chat opens with what it had and fetches only what is newer.
// Logging out reloads the page, which empties it.
const seen = new Map<string, Message[]>();

export function Chat({ teamId }: { teamId: string }) {
  const hydrated = useHydrated();
  const [messages, setMessages] = useState(() => seen.get(teamId));
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  // Time of the newest message received; a ref, so a new one does not restart the poll.
  const since = useRef(seen.get(teamId)?.at(-1)?.createdAt);
  const load = useCallback(async () => {
    const response = await call("list", { teamId, since: since.current }).catch(() => null);
    if (response?.ok) {
      const next: Message[] = (await response.json()).messages;
      since.current = next.at(-1)?.createdAt ?? since.current;
      // A full page may not reach back to what is shown, so it replaces the list instead of leaving a gap.
      setMessages((old = []) =>
        next.length === 200
          ? next
          : [...new Map([...old, ...next].map((m) => [m.id, m])).values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)),
      );
    }
    setFailed(!response?.ok);
  }, [teamId]);

  useEffect(() => {
    if (messages) seen.set(teamId, messages);
  }, [teamId, messages]);

  // shortcut: polls every 4s (the PRD's fallback); move to Supabase Realtime when delay or load matters.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const poll = async () => {
      if (!document.hidden) await load();
      if (!stopped) timer = setTimeout(poll, 4000);
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  // Follow new messages only, so a poll does not pull back someone reading older ones.
  const list = useRef<HTMLUListElement>(null);
  const lastId = messages?.at(-1)?.id;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lastId]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const response = await call("send", { teamId, body: text });
      if (response.ok) {
        setText("");
        await load();
      } else setError((await response.json().catch(() => null))?.error ?? "Something went wrong");
    } catch {
      setError("Could not reach the server");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-white">
      {failed && (
        <p role="alert" className="border-b px-3 py-2 text-sm text-destructive">
          Could not load new messages. Trying again.
        </p>
      )}
      <ul ref={list} aria-live="polite" className="flex h-[min(32rem,60dvh)] flex-col overflow-y-auto bg-[#f7f7f7] bg-[url(/chat-pattern.svg)] px-3 py-3">
        {!messages &&
          !failed &&
          ["w-2/3", "w-1/2 self-end", "w-3/5"].map((size) => <li key={size} aria-hidden="true" className={`mt-2 h-12 shrink-0 animate-pulse rounded-2xl bg-muted ${size}`} />)}
        {messages?.length === 0 && <li className="m-auto max-w-[22ch] text-center text-sm text-muted-foreground">No messages yet. Ask your first question here.</li>}
        {messages?.map((m, i) => {
          const at = new Date(m.createdAt);
          const before = messages[i - 1];
          const newDay = !before || dayOf(new Date(before.createdAt)) !== dayOf(at);
          // A run of messages from one person shows their name and initials once.
          const starts = newDay || before.from !== m.from;
          return (
            // The first auto margin keeps a short chat at the bottom, next to the box you type in.
            <li key={m.id} className={cn("shrink-0", starts ? "pt-3" : "pt-1", i === 0 && "mt-auto")}>
              {newDay && (
                <p className="mb-3 flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{dayLabel(at)}</p>
              )}
              <div className={cn("flex gap-2", m.mine && "justify-end")}>
                {!m.mine && (starts ? <Initials name={m.name} className="size-7 text-[11px]" /> : <span className="w-7 shrink-0" />)}
                <div className={cn("flex max-w-[82%] min-w-0 flex-col gap-0.5", m.mine ? "items-end" : "items-start")}>
                  {starts && !m.mine && (
                    <span className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                      {m.name}
                      {m.staff && <span className="rounded border border-[#fbdcae] bg-[#fff0da] px-1.5 text-[11px] text-warning">{m.staff}</span>}
                    </span>
                  )}
                  <div
                    className={cn(
                      "max-w-full rounded-2xl px-3 py-2 text-sm break-words",
                      m.mine ? "rounded-br-md bg-brand text-white" : m.staff ? "rounded-tl-md border border-[#fbdcae] bg-[#fff8ec]" : "rounded-tl-md border bg-white",
                    )}
                  >
                    <span className="whitespace-pre-wrap">{linked(m.body)}</span>
                    <time dateTime={m.createdAt} className={cn("float-right mt-1.5 ml-3 text-[11px] leading-none", m.mine ? "text-white/75" : "text-muted-foreground")}>
                      {at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
                    </time>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="border-t px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <form onSubmit={send} className="border-t p-2">
        <Label htmlFor="message" className="sr-only">
          Message
        </Label>
        <InputGroup>
          <InputGroupTextarea
            id="message"
            rows={1}
            placeholder="Type a message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends, Shift+Enter starts a line. On a touch keyboard Enter stays a new line.
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || matchMedia("(pointer: coarse)").matches) return;
              e.preventDefault();
              if (!sending) e.currentTarget.form!.requestSubmit();
            }}
            required
            maxLength={2000}
            className="field-sizing-content max-h-32 min-h-[42px] py-2.5"
          />
          <InputGroupAddon align="inline-end" className="self-end pb-1">
            <InputGroupButton type="submit" variant="default" size="icon-sm" aria-label="Send" title="Send" disabled={!hydrated} pending={sending}>
              {!sending && <SendHorizontalIcon aria-hidden="true" />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </form>
    </div>
  );
}
