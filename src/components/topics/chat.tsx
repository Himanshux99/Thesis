"use client";

import { jsonHeaders } from "@/lib/json-headers";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHydrated } from "@/components/use-hydrated";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

type Message = { id: string; body: string; createdAt: string; name: string; mine: boolean };

const call = (path: string, body: object) =>
  fetch(`/api/chat/${path}`, { method: "POST", headers: jsonHeaders(), body: JSON.stringify(body) });

export type Thread = { value: string; label: string };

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

export function Chat({ teamId, threads }: { teamId: string; threads: Thread[] }) {
  const [thread, setThread] = useState(threads[0].value);
  return (
    <div className="flex flex-col gap-3">
      {threads.length > 1 && (
        <>
          <Label htmlFor="thread">Discussion</Label>
          <NativeSelect id="thread" value={thread} onChange={(e) => setThread(e.target.value)}>
            {threads.map((t) => (
              <NativeSelectOption key={t.value} value={t.value}>
                {t.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </>
      )}
      {/* Remounted per discussion, so messages never mix. */}
      <Messages key={thread} teamId={teamId} thread={thread} />
    </div>
  );
}

function Messages({ teamId, thread }: { teamId: string; thread: string }) {
  const hydrated = useHydrated();
  const [messages, setMessages] = useState<Message[]>();
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    const response = await call("list", { teamId, thread }).catch(() => null);
    if (response?.ok) setMessages((await response.json()).messages);
    setFailed(!response?.ok);
  }, [teamId, thread]);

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
      const response = await call("send", { teamId, body: text, thread });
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
    <div className="flex flex-col gap-3">
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Could not load new messages. Trying again.
        </p>
      )}
      <ul ref={list} aria-live="polite" className="flex max-h-96 min-h-24 flex-col gap-3 overflow-y-auto">
        {!messages &&
          !failed &&
          ["w-2/3", "w-1/2 self-end", "w-3/5"].map((size) => <li key={size} aria-hidden="true" className={`h-12 shrink-0 animate-pulse rounded-lg bg-muted ${size}`} />)}
        {messages?.length === 0 && <li className="m-auto text-center text-sm text-muted-foreground">No messages yet. Ask your first question here.</li>}
        {messages?.map((m) => (
          <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 break-words ${m.mine ? "self-end bg-primary text-primary-foreground" : "self-start bg-muted"}`}>
            <span className={`block text-xs ${m.mine ? "text-primary-foreground/75" : "text-muted-foreground"}`}>
              {m.mine ? "You" : m.name}, {new Date(m.createdAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
            </span>
            <span className="whitespace-pre-wrap">{linked(m.body)}</span>
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="flex flex-col gap-2">
        <Label htmlFor="message">Message</Label>
        <Textarea id="message" value={text} onChange={(e) => setText(e.target.value)} required maxLength={2000} />
        <Button type="submit" disabled={!hydrated} pending={sending} className="w-full sm:w-auto sm:self-end">
          Send
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
