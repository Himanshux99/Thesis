import { db } from "@/lib/db";
import { showTime } from "@/lib/time";
import { hiddenSince } from "@/modules/allocation/engine";
import { reviewName } from "@/modules/workflow/forms";
import { notify, notifyAll } from "./index";

const SOON_MS = 48 * 60 * 60_000;

// Run daily. The key holds the deadline, so each one is announced once and a moved one again.
export async function sendReminders(cycleId: string, now = new Date()) {
  const cycle = await db.cycle.findUniqueOrThrow({ where: { id: cycleId }, include: { rounds: true, forms: true } });
  const soon = (date: Date | null) => !!date && date > now && date.getTime() - now.getTime() <= SOON_MS;
  const options = (what: string, date: Date, link: string) => ({ link, email: true, push: true, key: `${what}:${cycleId}:${date.getTime()}` });

  const formation = cycle.formationDeadline;
  if (soon(formation)) {
    const students = await db.user.findMany({ where: { cycleId, role: "student" }, select: { id: true } });
    await notify(students.map((s) => s.id), `Teams must be locked by ${showTime(formation!)}`, options("formation", formation!, "/student"));
  }
  if (cycle.allocationStartedAt) {
    for (const round of cycle.rounds.filter((r) => soon(r.deadline))) {
      const pending = await db.allocationRequest.findMany({ where: { cycleId, status: "pending", round: round.number } });
      const text = `${cycle.name}: round ${round.number} ends ${showTime(round.deadline)}. Answer your waiting teams`;
      await notify([...new Set(pending.map((r) => r.mentorId))], text, options("round", round.deadline, "/mentor"));
    }
  }
  // A reminder would give away a match that is still hidden.
  const since = hiddenSince(cycle);
  const matched = { status: "accepted" as const, ...(since && { decidedAt: { lt: since } }) };
  const live = cycle.forms.filter((f) => f.open && !(f.startsAt && f.startsAt > now));
  // A scheduled form opens with nobody pressing a button, so it is announced here.
  for (const window of live.filter((f) => f.startsAt && (!f.deadline || f.deadline > now))) {
    const teams = await db.team.findMany({ where: { cycleId, requests: { some: matched } } });
    const label = window.form === "topic" ? "topic" : reviewName(Number(window.form.slice(-1)));
    const link = window.form === "topic" ? "/student/topics" : "/student/reviews";
    const text = `The ${label} form is open${window.deadline ? ` until ${showTime(window.deadline)}` : ""}`;
    await notifyAll(teams.map((team) => ({ teamId: team.id, text, link, push: true, key: `${window.form}Open:${cycleId}:${window.startsAt!.getTime()}` })));
  }
  for (const window of live.filter((f) => soon(f.deadline))) {
    const done =
      window.form === "topic"
        ? { topics: { some: { status: "approved" as const } } }
        : { reviews: { some: { number: Number(window.form.slice(-1)), status: { in: ["submitted" as const, "completed" as const] } } } };
    const teams = await db.team.findMany({ where: { cycleId, requests: { some: matched }, NOT: done } });
    const label = window.form === "topic" ? "topic" : reviewName(Number(window.form.slice(-1)));
    const text = `The ${label} form closes ${showTime(window.deadline!)}`;
    await notifyAll(teams.map((team) => ({ teamId: team.id, text, ...options(window.form, window.deadline!, "/student") })));
  }
}
