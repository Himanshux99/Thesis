"use client";

import { BellRingIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const decode = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

// Also moves the browser's subscription to whoever is signed in now.
async function save(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  const response = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, ...keys }),
  });
  if (!response.ok) throw new Error("Could not save this browser");
}

export function PushButton({ publicKey }: { publicKey: string }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      const registration = await navigator.serviceWorker?.getRegistration();
      const subscription = await registration?.pushManager?.getSubscription();
      if (!subscription || Notification.permission !== "granted") return;
      await save(subscription);
      setOn(true);
    })().catch(console.error); // the button stays, so the user can try again
  }, []);

  async function turnOn() {
    setSending(true);
    setError("");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("This browser cannot receive push messages");
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked in this browser");
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      await save(await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decode(publicKey) }));
      setOn(true);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (on)
    return (
      <p role="status" className="flex min-h-10 items-center gap-2 text-sm text-muted-foreground max-sm:w-full max-sm:justify-center">
        <BellRingIcon className="size-4" aria-hidden="true" />
        Push messages are on for this browser
      </p>
    );

  return (
    <div className="flex flex-col items-start gap-1 max-sm:w-full">
      <Button variant="outline" onClick={turnOn} pending={sending} className="max-sm:w-full">
        Turn on push messages
      </Button>
      {error && <p role="status" className="text-sm">{error}</p>}
    </div>
  );
}
