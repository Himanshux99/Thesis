import { db } from "@/lib/db";
import { advanceExpired } from "@/modules/allocation/store";
import { sendReminders } from "@/modules/notifications/reminders";

export const dynamic = "force-dynamic";

// Vercel sends CRON_SECRET as a bearer token. Backup only: pages and actions apply deadlines themselves.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  for (const { id, departmentId } of await db.cycle.findMany({ where: { active: true } })) {
    await advanceExpired({ cycleId: id, departmentId });
    await sendReminders(id);
  }
  return Response.json({});
}
