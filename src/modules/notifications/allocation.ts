import { db } from "@/lib/db";
import { hiddenSince, type Request } from "@/modules/allocation/engine";
import { notifyAll } from "./index";

// Once the last round has ended, opens the answers to students and tells each team its result, once.
export async function releaseResults(cycleId: string) {
  const due = () => ({
    id: cycleId,
    active: true,
    resultsHeldSince: { not: null },
    allocationStartedAt: { not: null },
    rounds: { none: { deadline: { gte: new Date() } } },
  });
  if (!(await db.cycle.findFirst({ where: due(), select: { id: true } }))) return;
  const since = await db.$transaction(async (tx) => {
    // The same row lock as every allocation change, so none lands between the check and the release.
    await tx.cycle.update({ where: { id: cycleId }, data: { updatedAt: new Date() } });
    const cycle = await tx.cycle.findFirst({ where: due() });
    // A request still pending has yet to be expired.
    if (!cycle || (await tx.allocationRequest.count({ where: { cycleId, status: "pending" } }))) return null;
    await tx.cycle.update({ where: { id: cycleId }, data: { resultsHeldSince: null } });
    return cycle.resultsHeldSince;
  });
  if (!since) return;
  const teams = await db.team.findMany({
    where: { cycleId, lockedAt: { not: null } },
    select: { id: true, requests: { where: { status: "accepted" }, select: { decidedAt: true, mentor: { select: { name: true } } } } },
  });
  await notifyAll(
    teams.flatMap(({ id: teamId, requests: [match] }) => {
      if (match?.decidedAt && match.decidedAt < since) return []; // matched before the run, and told then
      const text = match ? `${match.mentor.name} is your mentor` : "No mentor yet. The admin will match your team";
      return [{ teamId, text, link: "/student", email: true, push: true }];
    }),
  );
}

// Tells people what an allocation change meant for them.
export async function announce(requests: Request[]) {
  if (!requests.length) return;
  const mentors = await db.user.findMany({
    where: { id: { in: requests.map((r) => r.mentorId) } },
    select: { id: true, name: true },
  });
  const names = new Map(mentors.map((m) => [m.id, m.name]));
  const teams = await db.team.findMany({ where: { id: { in: requests.map((r) => r.teamId) } }, select: { id: true, cycleId: true, cycle: true } });
  const batches = new Map(teams.map((t) => [t.id, t.cycle.name]));
  // Until the release, only mentors hear anything.
  const hidden = new Set(teams.filter((t) => hiddenSince(t.cycle)).map((t) => t.id));
  await notifyAll(
    requests.flatMap(({ teamId, mentorId, status }): Parameters<typeof notifyAll>[0] => {
      if (status === "pending") return [{ userIds: [mentorId], text: `A team in ${batches.get(teamId)} is waiting for your answer`, link: "/mentor" }];
      if (status === "cancelled" || hidden.has(teamId)) return [];
      if (status === "accepted") {
        return [{ teamId, text: `${names.get(mentorId)} is your mentor`, link: "/student", email: true, push: true }];
      }
      const why = status === "expired" ? "did not answer in time" : "declined your team";
      return [{ teamId, text: `${names.get(mentorId)} ${why}`, link: "/student" }];
    }),
  );
  for (const cycleId of new Set(teams.map((t) => t.cycleId))) await releaseResults(cycleId);
}
