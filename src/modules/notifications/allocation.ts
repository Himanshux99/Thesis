import { db } from "@/lib/db";
import type { Request } from "@/modules/allocation/engine";
import { notifyAll } from "./index";

// Tells people what an allocation change meant for them.
export async function announce(requests: Request[]) {
  if (!requests.length) return;
  const mentors = await db.user.findMany({
    where: { id: { in: requests.map((r) => r.mentorId) } },
    select: { id: true, name: true },
  });
  const names = new Map(mentors.map((m) => [m.id, m.name]));
  const teams = await db.team.findMany({ where: { id: { in: requests.map((r) => r.teamId) } }, select: { id: true, cycle: { select: { name: true } } } });
  const batches = new Map(teams.map((t) => [t.id, t.cycle.name]));
  await notifyAll(
    requests.flatMap(({ teamId, mentorId, status }): Parameters<typeof notifyAll>[0] => {
      if (status === "pending") return [{ userIds: [mentorId], text: `A team in ${batches.get(teamId)} is waiting for your answer`, link: "/mentor" }];
      if (status === "cancelled") return [];
      if (status === "accepted") {
        return [{ teamId, text: `${names.get(mentorId)} is your mentor`, link: "/student", email: true, push: true }];
      }
      const why = status === "expired" ? "did not answer in time" : "declined your team";
      return [{ teamId, text: `${names.get(mentorId)} ${why}`, link: "/student" }];
    }),
  );
}
