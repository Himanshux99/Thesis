"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function LogOut() {
  const [sending, setSending] = useState(false);
  async function logOut() {
    setSending(true);
    const { error } = await authClient.signOut();
    if (error) return setSending(false);
    window.location.assign("/login");
  }
  return (
    <Button variant="outline" size="sm" onClick={logOut} pending={sending}>
      Log out
    </Button>
  );
}
