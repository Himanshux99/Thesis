import { db } from "@/lib/db";
import type { Viewer } from "@/modules/auth/guard";
import { assertCurrent, teamAccess } from "@/modules/topics/access";

// Messages are never deleted, so a chat stays readable after the cycle.
export async function listMessages(viewer: Viewer, teamId: string, since?: string) {
  await teamAccess(viewer, teamId);
  // The 10s overlap catches a message saved late with an earlier time; the browser drops repeats by id.
  // shortcut: at most the latest 200, so older ones are unreachable; page them when a chat outgrows that.
  const messages = await db.message.findMany({
    where: { teamId, createdAt: since ? { gte: new Date(Date.parse(since) - 10_000) } : undefined }, // one chat per team; older per-topic messages show in it too
    include: { sender: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 200,
  });
  return messages.reverse().map(({ id, body, createdAt, senderId, sender }) => ({
    id,
    body,
    createdAt: createdAt.toISOString(),
    name: sender.name,
    mine: senderId === viewer.user.id,
  }));
}

export async function sendMessage(viewer: Viewer, teamId: string, body: string) {
  assertCurrent(await teamAccess(viewer, teamId));
  await db.message.create({ data: { teamId, senderId: viewer.user.id, body } });
}
