"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

const decode = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function PushButton({ publicKey }: { publicKey: string }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function turnOn() {
    setSending(true);
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("This browser cannot receive push messages");
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked in this browser");
      await navigator.serviceWorker.register("/sw.js");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decode(publicKey) });
      const { endpoint, keys } = subscription.toJSON();
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ endpoint, ...keys }),
      });
      if (!response.ok) throw new Error("Could not save this browser");
      setMessage("Push messages are on for this browser");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 max-sm:w-full">
      <Button variant="outline" onClick={turnOn} pending={sending} className="max-sm:w-full">
        Turn on push messages
      </Button>
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  );
}
