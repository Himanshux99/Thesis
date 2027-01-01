"use client";

import { useLinkStatus } from "next/link";
import { LoaderCircleIcon } from "lucide-react";

// Put inside a <Link>. The old page stays up until the new one is ready, so the link says it heard the click.
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <LoaderCircleIcon data-pending className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : null;
}
