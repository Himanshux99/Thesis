// Email and push. Both stay off until their keys are set, and neither may throw into the action.
import webpush from "web-push";
import type { PushSubscription } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { currentStage } from "@/lib/sim";

export async function sendEmail(to: string, subject: string) {
  const { EMAIL_ENABLED, RESEND_API_KEY, EMAIL_FROM, BETTER_AUTH_URL } = process.env;
  // Testing copies hold made-up addresses that may belong to real people.
  if (currentStage()) return;
  if (EMAIL_ENABLED !== "true" || !RESEND_API_KEY || !EMAIL_FROM) return;
  // shortcut: no retry or daily quota handling (Resend free: 100 a day); queue before department-wide mail.
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, text: `${subject}\n\n${BETTER_AUTH_URL ?? ""}` }),
  });
  if (!response.ok) throw new Error(`Email failed: ${response.status}`);
}

export async function sendPush(subscriptions: PushSubscription[], text: string, link: string) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return;
  const options = { vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY } };
  for (const { endpoint, p256dh, auth } of subscriptions) {
    try {
      await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify({ text, link }), options);
    } catch (error) {
      // The browser dropped this subscription.
      if ([404, 410].includes((error as { statusCode?: number }).statusCode ?? 0)) {
        await db.pushSubscription.deleteMany({ where: { endpoint } });
      } else console.error("push failed", error);
    }
  }
}
