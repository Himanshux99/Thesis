import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/modules/allocation/store";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { notify, notifyTeam } from "@/modules/notifications";
import { teamAccess, withTeam, type AccessTeam } from "@/modules/topics/access";
import { membersAsOf, pastIn } from "@/modules/users/history";
import { formState } from "@/modules/workflow";
import { markingOf } from "./marking";

type Tx = Prisma.TransactionClient;
export type ReviewNumber = 1 | 2;

// Why this review cannot be worked on yet, or null.
export async function blocker(tx: Tx, teamId: string, number: ReviewNumber) {
  if (number === 2) {
    const first = await tx.review.count({ where: { teamId, number: 1, status: "completed" } });
    return first ? null : "Review 1 is not completed yet";
  }
  if (!(await tx.topic.count({ where: { teamId, status: "approved" } }))) return "A topic must be approved first";
  const form = await tx.upload.count({ where: { teamId, topicId: null, contributionId: null, ready: true } });
  return form ? null : "Upload the signed approval form first";
}

// What must hold for a student to change anything on a review.
export async function assertReviewOpen(tx: Tx, viewer: Viewer, teamId: string, number: ReviewNumber) {
  if (viewer.user.role !== "student") throw new HttpError(403, "You are not allowed to do this");
  const { state } = await formState(`review${number}`, teamId, tx);
  if (state === "closed") throw new HttpError(409, `Review ${number} has not been released`);
  if (state === "locked") throw new HttpError(409, "The deadline has passed. Your leader can ask for an extension");
  const why = await blocker(tx, teamId, number);
  if (why) throw new HttpError(409, why);
  const review = await tx.review.findUnique({ where: { teamId_number: { teamId, number } } });
  if (review?.status === "submitted") throw new HttpError(409, "This review is with your mentor");
  if (review?.status === "completed") throw new HttpError(409, "This review is completed");
  return review;
}

export const saveEntry = (viewer: Viewer, teamId: string, number: ReviewNumber, userId: string, text: string) =>
  withTeam(viewer, teamId, async (tx, team) => {
    await assertReviewOpen(tx, viewer, teamId, number);
    if (userId !== viewer.user.id && team.leaderId !== viewer.user.id) {
      throw new HttpError(403, "Only the team leader can edit someone else's entry");
    }
    if (!(await tx.teamMember.count({ where: { teamId, userId } }))) throw new HttpError(404, "That student is not in your team");
    const { id: reviewId } = await tx.review.upsert({
      where: { teamId_number: { teamId, number } },
      create: { teamId, number },
      update: {},
    });
    await tx.contribution.upsert({
      where: { reviewId_userId: { reviewId, userId } },
      create: { reviewId, userId, text },
      update: { text },
    });
  });

export async function submitReview(viewer: Viewer, teamId: string, number: ReviewNumber, completion: number) {
  const { mentorId, cycleId } = await withTeam(viewer, teamId, async (tx, team) => {
    if (team.leaderId !== viewer.user.id) throw new HttpError(403, "Only the team leader can submit");
    const review = await assertReviewOpen(tx, viewer, teamId, number);
    const members = await tx.teamMember.findMany({ where: { teamId } });
    const written = review ? await tx.contribution.findMany({ where: { reviewId: review.id } }) : [];
    if (members.some((m) => !written.some((c) => c.userId === m.userId))) {
      throw new HttpError(409, "Every member needs an entry first");
    }
    await tx.review.update({ where: { id: review!.id }, data: { status: "submitted", completion, submittedAt: new Date() } });
    await audit(tx, team.cycleId, viewer.user.id, "review.submitted", { teamId, number, completion });
    return { mentorId: team.requests[0].mentorId, cycleId: team.cycleId };
  });
  const batch = await db.cycle.findUniqueOrThrow({ where: { id: cycleId }, select: { name: true } });
  await notify([mentorId], `A team in ${batch.name} submitted Review ${number}`, { link: `/mentor/teams/${teamId}` });
}

async function submitted(tx: Tx, team: AccessTeam, number: ReviewNumber) {
  const review = await tx.review.findUnique({ where: { teamId_number: { teamId: team.id, number } }, include: { marks: true } });
  if (!review) throw new HttpError(409, "This review has not been submitted");
  return review;
}

function assertMentor(viewer: Viewer, team: AccessTeam) {
  // teamAccess already limits mentors to their own teams; this keeps the team itself out.
  if (team.requests[0].mentorId !== viewer.user.id) throw new HttpError(403, "You are not allowed to do this");
}

export async function rejectReview(viewer: Viewer, teamId: string, number: ReviewNumber, reason: string) {
  await withTeam(viewer, teamId, async (tx, team) => {
    assertMentor(viewer, team);
    const review = await submitted(tx, team, number);
    if (review.status !== "submitted") throw new HttpError(409, "This review is not waiting for you");
    await tx.review.update({ where: { id: review.id }, data: { status: "rejected", reason } });
    await audit(tx, team.cycleId, viewer.user.id, "review.rejected", { teamId, number, reason });
  });
  await notifyTeam(teamId, `Review ${number} was sent back`, { link: "/student/reviews" });
}

export type Evaluation = {
  members: string[];
  categories: string[];
  marks: number[]; // one row per member, one column per category
  completion: number;
  domain?: string;
  qualityGrade?: string;
  nature?: string;
};

// Accepts a submitted review with its marks. Sending it again corrects a completed one.
export async function evaluate(viewer: Viewer, teamId: string, number: ReviewNumber, input: Evaluation) {
  await withTeam(viewer, teamId, async (tx, team) => {
    assertMentor(viewer, team);
    const review = await submitted(tx, team, number);
    if (review.status !== "submitted" && review.status !== "completed") {
      throw new HttpError(409, "This review is not waiting for you");
    }
    const categories = markingOf(await tx.cycle.findUniqueOrThrow({ where: { id: team.cycleId } }))[`${number}`];
    const members = (await tx.teamMember.findMany({ where: { teamId } })).map((m) => m.userId);
    const { marks, completion, domain, qualityGrade, nature } = input;
    const sameForm =
      input.categories.join("\n") === categories.map((c) => c.name).join("\n") &&
      [...input.members].sort().join() === [...members].sort().join() &&
      marks.length === members.length * categories.length;
    if (!sameForm) throw new HttpError(409, "The form has changed. Reload the page");
    if (number === 2 && !(domain && qualityGrade && nature)) throw new HttpError(400, "Fill in the project classification");

    const rows = input.members.map((userId, m) => ({
      userId,
      marks: Object.fromEntries(
        categories.map(({ name, max }, c) => {
          const value = marks[m * categories.length + c];
          if (value > max) throw new HttpError(400, `${name} is out of ${max}`);
          return [name, value];
        }),
      ),
    }));
    await tx.mark.deleteMany({ where: { reviewId: review.id } });
    await tx.mark.createMany({ data: rows.map((row) => ({ reviewId: review.id, ...row })) });
    await tx.review.update({
      where: { id: review.id },
      data: { status: "completed", completion, domain, qualityGrade, nature, completedAt: review.completedAt ?? new Date() },
    });
    await audit(tx, team.cycleId, viewer.user.id, "review.evaluated", {
      teamId,
      number,
      before: { completion: review.completion, marks: review.marks.map(({ userId, marks }) => ({ userId, marks: marks as Prisma.InputJsonValue })) },
      after: { completion, marks: rows },
    });
  });
  await notifyTeam(teamId, `Review ${number} is completed. Your marks are in`, { link: "/student/reviews" });
}

// Both reviews as the team and its mentor see them.
export async function reviewPage(viewer: Viewer, teamId: string) {
  const team = await teamAccess(viewer, teamId);
  const [members, rows, cycle, topic, domains] = await Promise.all([
    db.teamMember.findMany({
      where: { teamId },
      include: { user: { select: { name: true, rollNumber: true, division: true, past: pastIn(team.cycleId) } } },
    }),
    db.review.findMany({
      where: { teamId },
      include: { marks: true, contributions: { include: { uploads: { where: { ready: true }, orderBy: { createdAt: "asc" } } } } },
    }),
    db.cycle.findUniqueOrThrow({ where: { id: team.cycleId } }),
    db.topic.findFirst({ where: { teamId, status: "approved" }, select: { title: true } }),
    db.domain.findMany({ where: { teams: { some: { id: teamId } } }, select: { name: true } }),
  ]);
  const reviews = await Promise.all(
    ([1, 2] as const).map(async (number) => {
      const [form, why, extension] = await Promise.all([
        formState(`review${number}`, teamId),
        blocker(db, teamId, number),
        db.formExtension.findFirst({ where: { teamId, form: `review${number}` }, orderBy: { createdAt: "desc" } }),
      ]);
      const data = rows.find((r) => r.number === number);
      return { number, data, categories: markingOf(cycle)[`${number}`], form, blocker: why, extension };
    }),
  );
  return { team, members: membersAsOf(members), reviews, title: topic?.title ?? "", domains: domains.map((d) => d.name), mentor: team.requests[0].mentor.name };
}

// The department admin's view of every mark.
export async function allMarks({ scope }: Viewer, cycleId = scope.cycleId) {
  // Past cycles too, but only the admin's own department's.
  const { departmentId } = scope;
  const cycle = await db.cycle.findFirst({ where: { id: cycleId, departmentId } });
  if (!cycle) throw new HttpError(404, "Cycle not found");
  const teams = await db.team.findMany({
    where: { departmentId, cycleId },
    include: {
      members: { include: { user: { select: { id: true, name: true, rollNumber: true, division: true, past: pastIn(cycleId) } } } },
      reviews: { where: { status: "completed" }, include: { marks: true }, orderBy: { number: "asc" } },
    },
    orderBy: [{ groupId: "asc" }, { code: "asc" }],
  });
  return { name: cycle.name, marking: markingOf(cycle), teams: teams.map((t) => ({ ...t, members: membersAsOf(t.members) })) };
}
