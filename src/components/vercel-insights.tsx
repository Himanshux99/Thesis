"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

// Keeps search terms (student names in ?q=) and team invite codes out of Vercel.
const stripQuery = <T extends { url: string }>(event: T): T => ({ ...event, url: event.url.split(/[?#]/)[0].replace(/\/join\/[^/]+/, "/join/[code]") });

export function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={stripQuery} />
      <SpeedInsights beforeSend={stripQuery} />
    </>
  );
}
