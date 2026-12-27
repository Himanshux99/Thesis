"use client";

import { TriangleAlertIcon } from "lucide-react";
import { Empty } from "@/components/blocks";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-3 p-4 pt-16">
      <Empty icon={TriangleAlertIcon} title="This page did not load">
        Your saved work is safe. Try again, and if it keeps failing, tell the admin.
      </Empty>
      <Button onClick={() => retry()}>Try again</Button>
    </main>
  );
}
