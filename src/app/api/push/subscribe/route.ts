import { z } from "zod";
import { db } from "@/lib/db";
import { handle } from "@/modules/auth/guard";

// Only the browsers' own push services, so the server cannot be pointed at another host.
const PUSH_HOSTS = /(^|\.)(googleapis\.com|push\.apple\.com|mozilla\.com|windows\.com)$/;

const schema = z.strictObject({
  endpoint: z.url({ protocol: /^https$/ }).max(1000).refine((url) => PUSH_HOSTS.test(new URL(url).hostname)),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
});

export const POST = (request: Request) =>
  handle(
    request,
    ["student", "mentor", "super_admin"],
    schema,
    async (viewer, { endpoint, ...keys }) => {
      const data = { userId: viewer.user.id, ...keys };
      await db.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
      return { status: 201 };
    },
    { reads: true, noCycle: true },
  );
