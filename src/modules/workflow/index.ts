import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hiddenSince } from "@/modules/allocation/engine";
import { fromInput, showTime } from "@/lib/time";
import { audit } from "@/modules/allocation/store";
import { HttpError, isUniqueViolation, type Viewer } from "@/modules/auth/guard";
import { notifyAdmins, notifyAll, notifyTeam } from "@/modules/notifications";
import { withTeam } from "@/modules/topics/access";
import { FORM_LABELS, type Form } from "./forms";

export const getWindow = ({ scope }: Viewer, form: Form, tx: Prisma.TransactionClient = db) =>
  tx.formWindow.findUnique({ where: { cycleId_form: { cycleId: scope.cycleId, form } } });

export const listWindows = ({ scope }: Viewer) => db.formWindow.findMany({ where: { cycleId: scope.cycleId } });

// What a form's window allows, given the latest approved extension.
export function stateOf(window: { open: boolean; startsAt?: Date | null; deadline: Date | null } | null | undefined, extendedTo?: Date | null) {
  const now = new Date();
  if (!window?.open || (window.startsAt && window.startsAt > now)) return { state: "closed" as const, deadline: null };
  if (!window.deadline || window.deadline > now) return { state: "open" as const, deadline: window.deadline };
  return extendedTo && extendedTo > now
    ? { state: "open" as const, deadline: extendedTo }
    : { state: "locked" as const, deadline: window.deadline };
}

// Checked on every request, so the form locks at the exact time. Stopping the form overrides extensions.
export async function formState(form: Form, teamId: string, tx: Prisma.TransactionClient = db) {
  // The team's batch, which for a mentor need not be the one on screen.
  const window = await tx.formWindow.findFirst({ where: { form, cycle: { teams: { some: { id: teamId } } } } });
  const state = stateOf(window);
  if (state.state !== "locked") return state;
  const extension = await tx.formExtension.findFirst({
    where: { teamId, form, status: "approved" },
    orderBy: { newDeadline: "desc" },
  });
  return stateOf(window, extension?.newDeadline);
}

export async function saveForm(viewer: Viewer, form: Form, mode: "yes" | "no" | "later", input: string, startInput = "") {
  const { user, scope } = viewer;
  const deadline = input ? fromInput(input) : null;
  const before = await getWindow(viewer, form);
  const now = new Date();
  const open = mode !== "no";
  const scheduled = mode === "later" && startInput ? fromInput(startInput) : null;
  if (mode === "later" && !(scheduled && scheduled > now)) throw new HttpError(400, "Set a start time in the future");
  if (scheduled && deadline && deadline <= scheduled) throw new HttpError(400, "The deadline must be after the start time");
  // A start that has passed is kept, so the daily job can still announce it.
  const startsAt = scheduled ?? (mode === "yes" && before?.startsAt && before.startsAt <= now ? before.startsAt : null);
  // An unchanged past deadline is fine (stopping a finished form); a new one must be ahead.
  const minute = (date?: Date | null) => date && Math.floor(date.getTime() / 60_000);
  if (deadline && minute(deadline) !== minute(before?.deadline) && deadline <= new Date()) {
    throw new HttpError(400, "A new deadline must be in the future");
  }
  await db.$transaction(async (tx) => {
    await tx.formWindow.upsert({
      where: { cycleId_form: { cycleId: scope.cycleId, form } },
      create: { cycleId: scope.cycleId, form, open, startsAt, deadline },
      update: { open, startsAt, deadline },
    });
    await audit(tx, scope.cycleId, user.id, `${form}Form.saved`, {
      before: before && { open: before.open, startsAt: before.startsAt?.toISOString() ?? null, deadline: before.deadline?.toISOString() ?? null },
      after: { open, startsAt: startsAt?.toISOString() ?? null, deadline: deadline?.toISOString() ?? null },
    });
  });
  const wasLive = before?.open && !(before.startsAt && before.startsAt > now);
  if (!open || scheduled || wasLive || (deadline && deadline <= new Date())) return;
  const since = hiddenSince(await db.cycle.findUniqueOrThrow({ where: { id: scope.cycleId } }));
  const teams = await db.team.findMany({
    where: { cycleId: scope.cycleId, requests: { some: { status: "accepted", ...(since && { decidedAt: { lt: since } }) } } },
    select: { id: true },
  });
  const text = `${FORM_LABELS[form]} is open${deadline ? ` until ${showTime(deadline)}` : ""}`;
  const link = form === "topic" ? "/student/topics" : "/student/reviews";
  await notifyAll(teams.map((team) => ({ teamId: team.id, text, link, push: true })));
}

export async function requestExtension(viewer: Viewer, teamId: string, form: Form, reason: string) {
  try {
    await withTeam(viewer, teamId, async (tx, team) => {
      if (team.leaderId !== viewer.user.id) throw new HttpError(403, "Only the team leader can do this");
      if ((await formState(form, teamId, tx)).state !== "locked") {
        throw new HttpError(409, `${FORM_LABELS[form]} is not past its deadline`);
      }
      if (form === "topic") {
        if (await tx.topic.count({ where: { teamId, status: "approved" } })) throw new HttpError(409, "Your topic is already approved");
      } else {
        const done = { teamId, number: Number(form.slice(-1)), status: { in: ["submitted" as const, "completed" as const] } };
        if (await tx.review.count({ where: done })) throw new HttpError(409, "This review is already submitted");
      }
      await tx.formExtension.create({ data: { teamId, form, reason } });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "You have already asked. Wait for the admin");
    throw error;
  }
  const { cycle } = await db.team.findUniqueOrThrow({ where: { id: teamId }, select: { cycle: { select: { name: true } } } });
  await notifyAdmins(viewer.scope.departmentId, `A team in ${cycle.name} asked for more time: ${FORM_LABELS[form]}`, { email: true, push: true });
}

export const listExtensions = ({ scope }: Viewer) =>
  db.formExtension.findMany({
    where: { status: "pending", team: scope },
    include: { team: { select: { code: true } } },
    orderBy: { createdAt: "asc" },
  });

export async function decideExtension(viewer: Viewer, id: string, decision: "approve" | "reject", input: string) {
  const { user, scope } = viewer;
  const newDeadline = decision === "approve" && input ? fromInput(input) : null;
  if (decision === "approve" && !(newDeadline && newDeadline > new Date())) {
    throw new HttpError(400, "Set a new deadline in the future");
  }
  const decided = await db.$transaction(async (tx) => {
    const extension = await tx.formExtension.findFirst({ where: { id, team: scope } });
    if (!extension) throw new HttpError(404, "Request not found");
    const status = decision === "approve" ? "approved" : "rejected";
    const { count } = await tx.formExtension.updateMany({
      where: { id, status: "pending" },
      data: { status, newDeadline, decidedAt: new Date() },
    });
    if (!count) throw new HttpError(409, "This request is already decided");
    await audit(tx, scope.cycleId, user.id, `extension.${status}`, {
      teamId: extension.teamId,
      newDeadline: newDeadline?.toISOString() ?? null,
    });
    return { teamId: extension.teamId, form: extension.form as Form, status };
  });
  await notifyTeam(decided.teamId, `Your extension request was ${decided.status}: ${FORM_LABELS[decided.form]}`, {
    link: decided.form === "topic" ? "/student/topics" : "/student/reviews",
  });
}
