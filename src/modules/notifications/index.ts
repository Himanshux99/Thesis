import { db } from "@/lib/db";
import type { Viewer } from "@/modules/auth/guard";
import { sendEmail, sendPush } from "./send";

type Options = { link?: string; email?: boolean; push?: boolean; key?: string };

type Message = Options & { text: string } & ({ userIds: string[] } | { teamId: string; except?: string });

// Call after the action has committed. A failure here is logged and never undoes it.
// Takes a whole batch, so the number of queries does not grow with the number of teams or people.
export async function notifyAll(messages: Message[]) {
  try {
    const teamIds = messages.flatMap((m) => ("teamId" in m ? [m.teamId] : []));
    const members = teamIds.length
      ? await db.teamMember.findMany({ where: { teamId: { in: teamIds } }, select: { teamId: true, userId: true } })
      : [];
    const addressed = messages.map((m) => ({
      ...m,
      to:
        "userIds" in m
          ? m.userIds
          : members.filter((member) => member.teamId === m.teamId && member.userId !== m.except).map((member) => member.userId),
    }));
    const users = await db.user.findMany({
      where: { id: { in: addressed.flatMap((m) => m.to) }, disabledAt: null },
      select: { id: true, email: true },
    });
    const emails = new Map(users.map((u) => [u.id, u.email]));
    const rows = addressed.flatMap(({ to, text, link = "/", email, push, key }) =>
      [...new Set(to)].filter((id) => emails.has(id)).map((userId) => ({ userId, text, link, email, push, key })),
    );
    if (!rows.length) return;
    const added = await db.notification.createManyAndReturn({
      data: rows.map(({ userId, text, link, key }) => ({ userId, text, link, dedupeKey: key })),
      skipDuplicates: true,
      select: { userId: true, dedupeKey: true },
    });
    // Only a keyed notice can be skipped, so only those need matching up.
    const fresh = new Set(added.map((n) => `${n.userId} ${n.dedupeKey}`));
    const sending = rows.filter((r) => !r.key || fresh.has(`${r.userId} ${r.key}`));
    const pushTo = sending.filter((r) => r.push).map((r) => r.userId);
    const subscriptions = pushTo.length ? await db.pushSubscription.findMany({ where: { userId: { in: pushTo } } }) : [];
    for (const { userId, text, link, email, push } of sending) {
      if (email) await sendEmail(emails.get(userId)!, text).catch(console.error);
      if (push) await sendPush(subscriptions.filter((s) => s.userId === userId), text, link).catch(console.error);
    }
  } catch (error) {
    console.error("notify failed", error);
  }
}

export const notify = (userIds: string[], text: string, options: Options = {}) => notifyAll([{ ...options, userIds, text }]);

export const notifyTeam = (teamId: string, text: string, options: Options = {}, except?: string) =>
  notifyAll([{ link: "/student", ...options, teamId, except, text }]);

// The admins of a department.
export async function notifyAdmins(departmentId: string, text: string, options: Options = {}) {
  const admins = await db.user.findMany({ where: { departmentId, role: "super_admin" }, select: { id: true } });
  await notify(admins.map((a) => a.id), text, { link: "/admin", ...options });
}

export const listNotifications = ({ user }: Viewer) =>
  db.notification.findMany({ where: { userId: user.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50 });

export const unreadCount = (userId: string) => db.notification.count({ where: { userId, readAt: null } });

// One of your own, or all of them without an id.
export const markRead = ({ user }: Viewer, id?: string) =>
  db.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
