"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Shows what other people changed: reloads the page data on return to the tab, and, with `poll`, every 30s while visible.
// shortcut: polling re-runs the page's queries; move to Supabase Realtime if database load matters.
export function AutoRefresh({ poll }: { poll: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      // Not while someone is writing: a teammate's save would otherwise replace their form.
      if (!document.hidden && !document.querySelector("[data-editing]")) router.refresh();
    };
    const timer = poll ? setInterval(refresh, 30_000) : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, poll]);
  return null;
}
