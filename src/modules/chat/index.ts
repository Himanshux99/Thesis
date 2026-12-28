import { db } from "@/lib/db";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { assertCurrent, teamAccess } from "@/modules/topics/access";

// "" is the team's general chat; otherwise one topic or one review of this team.
async function assertThread(teamId: string, thread: string) {
  if (!thread || /^review:[123]$/.test(thread)) return;
  const topicId = thread.startsWith("topic:") ? thread.slice(6) : "";
  if (!(await db.topic.count({ where: { id: topicId, teamId } }))) throw new HttpError(404, "Discussion not found");
}

// Messages are never deleted, so a chat stays readable after the cycle.
export async function listMessages(viewer: Viewer, teamId: string, thread = "") {
  await teamAccess(viewer, teamId);
  await assertThread(teamId, thread);
  // shortcut: the latest 200 on every poll; page and send only new ones when a chat outgrows that.
  const messages = await db.message.findMany({
    where: { teamId, thread },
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

export async function sendMessage(viewer: Viewer, teamId: string, body: string, thread = "") {
  assertCurrent(await teamAccess(viewer, teamId));
  await assertThread(teamId, thread);
  await db.message.create({ data: { teamId, senderId: viewer.user.id, body, thread } });
}
