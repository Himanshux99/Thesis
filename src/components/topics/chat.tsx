"use client";

import { SendHorizontalIcon } from "lucide-react";
import { jsonHeaders } from "@/lib/json-headers";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHydrated } from "@/components/use-hydrated";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Message = { id: string; body: string; createdAt: string; name: string; mine: boolean };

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
      <ul ref={list} aria-live="polite" className="flex h-[min(26rem,55dvh)] flex-col gap-2 overflow-y-auto bg-muted/50 p-3">
        {!messages &&
          !failed &&
          ["w-2/3", "w-1/2 self-end", "w-3/5"].map((size) => <li key={size} aria-hidden="true" className={`h-12 shrink-0 animate-pulse rounded-2xl bg-muted ${size}`} />)}
        {messages?.length === 0 && <li className="m-auto text-center text-sm text-muted-foreground">No messages yet. Ask your first question here.</li>}
        {messages?.map((m, i) => (
          // The first auto margin keeps a short chat at the bottom, next to the box you type in.
          <li
            key={m.id}
            className={`max-w-[85%] shrink-0 rounded-2xl px-3 py-2 text-sm break-words ${i === 0 ? "mt-auto" : ""} ${m.mine ? "self-end rounded-br-sm bg-[#181818] text-white" : "self-start rounded-bl-sm border bg-white"}`}
          >
            {!m.mine && <span className="block text-xs font-medium">{m.name}</span>}
            <span className="whitespace-pre-wrap">{linked(m.body)}</span>
            <span className={`block text-right text-[11px] ${m.mine ? "text-white/70" : "text-muted-foreground"}`}>
              {new Date(m.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
            </span>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="border-t px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <form onSubmit={send} className="flex items-end gap-2 border-t p-2">
        <Label htmlFor="message" className="sr-only">
          Message
        </Label>
        <Textarea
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
          className="field-sizing-content max-h-32 min-h-[42px] flex-1 resize-none"
        />
        <Button type="submit" aria-label="Send" title="Send" className="w-[42px] shrink-0 px-0" disabled={!hydrated} pending={sending}>
          {!sending && <SendHorizontalIcon aria-hidden="true" />}
        </Button>
      </form>
    </div>
  );
}
