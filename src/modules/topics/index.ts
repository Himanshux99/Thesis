import type { Prisma, TopicStatus } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/modules/allocation/store";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { notifyTeam } from "@/modules/notifications";
import { formState } from "@/modules/workflow";
import { teamAccess, withTeam } from "./access";

type Tx = Prisma.TransactionClient;
export type TopicInput = { title: string; description: string; links: string[] };

// Writes both the log the team and mentor read, and the audit log.
export async function record(
  tx: Tx,
  { user }: Viewer,
  topicId: string,
  action: string,
  data: Prisma.InputJsonObject = {},
  feedback?: string,
) {
  await tx.topicEvent.create({ data: { topicId, actorId: user.id, action, data, feedback } });
  const { team } = await tx.topic.findUniqueOrThrow({ where: { id: topicId }, select: { team: { select: { cycleId: true } } } });
  await audit(tx, team.cycleId, user.id, `topic.${action}`, { topicId, ...data, ...(feedback && { feedback }) });
}

export async function assertNoApproved(tx: Tx, teamId: string) {
  if (await tx.topic.count({ where: { teamId, status: "approved" } })) throw new HttpError(409, "A topic is already approved");
}

// What must hold for a student to add or change anything on a topic.
export async function assertOpen(tx: Tx, viewer: Viewer, teamId: string) {
  if (viewer.user.role !== "student") throw new HttpError(403, "You are not allowed to do this");
  const { state } = await formState("topic", teamId, tx);
  if (state === "closed") throw new HttpError(409, "The topic form is not open");
  if (state === "locked") throw new HttpError(409, "The deadline has passed. Your leader can ask for an extension");
  await assertNoApproved(tx, teamId);
}

export async function editableTopic(tx: Tx, teamId: string, topicId: string) {
  const topic = await tx.topic.findFirst({ where: { id: topicId, teamId } });
  if (!topic) throw new HttpError(404, "Topic not found");
  if (topic.status === "rejected") throw new HttpError(409, "A rejected topic cannot be changed. Add a new one");
  return topic;
}

// Any change by the team sends the topic back to the mentor.
export const changed = { status: "pending", version: { increment: 1 } } as const;

export const addTopic = (viewer: Viewer, teamId: string, input: TopicInput) =>
  withTeam(viewer, teamId, async (tx) => {
    await assertOpen(tx, viewer, teamId);
    const topic = await tx.topic.create({ data: { teamId, ...input } });
    await record(tx, viewer, topic.id, "created", input);
    return { id: topic.id };
  });

async function teamOfTopic({ scope }: Viewer, topicId: string) {
  const topic = await db.topic.findFirst({
    where: { id: topicId, team: { departmentId: scope.departmentId } },
    select: { teamId: true },
  });
  if (!topic) throw new HttpError(404, "Topic not found");
  return topic.teamId;
}

export async function editTopic(viewer: Viewer, topicId: string, input: TopicInput) {
  const teamId = await teamOfTopic(viewer, topicId);
  await withTeam(viewer, teamId, async (tx) => {
    await assertOpen(tx, viewer, teamId);
    const { title, description, links } = await editableTopic(tx, teamId, topicId);
    await tx.topic.update({ where: { id: topicId }, data: { ...input, ...changed } });
    await record(tx, viewer, topicId, "edited", { before: { title, description, links }, after: input });
  });
}

const statusFor = { approve: "approved", changes: "changes_requested", reject: "rejected" } satisfies Record<string, TopicStatus>;
export type Decision = keyof typeof statusFor;

// The mentor decides even after the form has closed. `version` is what they were looking at.
export async function decideTopic(viewer: Viewer, topicId: string, decision: Decision, version: number, feedback?: string) {
  const teamId = await teamOfTopic(viewer, topicId);
  await withTeam(viewer, teamId, async (tx) => {
    await assertNoApproved(tx, teamId);
    const topic = await editableTopic(tx, teamId, topicId);
    if (topic.version !== version) throw new HttpError(409, "This topic changed. Read it again before deciding");
    const status = statusFor[decision];
    await tx.topic.update({ where: { id: topicId }, data: { status } });
    await record(tx, viewer, topicId, status, {}, feedback);
  });
  const said = { approve: "approved", changes: "asked for changes to", reject: "rejected" }[decision];
  await notifyTeam(teamId, `Your mentor ${said} a topic`, { link: "/student/topics" });
}

export const saveGithub = (viewer: Viewer, teamId: string, url: string) =>
  withTeam(viewer, teamId, async (tx, team) => {
    if (!(await tx.topic.count({ where: { teamId, status: "approved" } }))) {
      throw new HttpError(409, "A topic must be approved first");
    }
    await tx.team.update({ where: { id: teamId }, data: { githubUrl: url } });
    await audit(tx, team.cycleId, viewer.user.id, "github.saved", { teamId, before: team.githubUrl, after: url });
  });

// Where the team stands on its topic, for the student home.
export async function topicSummary(viewer: Viewer, teamId: string) {
  await teamAccess(viewer, teamId);
  const [topics, form, signed] = await Promise.all([
    db.topic.findMany({ where: { teamId }, select: { title: true, status: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    formState("topic", teamId),
    db.upload.count({ where: { teamId, topicId: null, contributionId: null, project: false, ready: true } }),
  ]);
  return { topics, form, signed: signed > 0 };
}

// Everything the topic pages of the team and its mentor show.
export async function topicPage(viewer: Viewer, teamId: string) {
  const team = await teamAccess(viewer, teamId);
  const [members, topics, signedForm, files, form, extension] = await Promise.all([
    db.teamMember.findMany({ where: { teamId }, include: { user: { select: { name: true } } } }),
    db.topic.findMany({
      where: { teamId },
      include: {
        events: { include: { actor: { select: { name: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
        uploads: { where: { ready: true }, orderBy: { createdAt: "asc" } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.upload.findFirst({ where: { teamId, topicId: null, contributionId: null, project: false, ready: true } }),
    db.upload.findMany({ where: { teamId, project: true, ready: true }, orderBy: { createdAt: "asc" } }),
    formState("topic", teamId),
    db.formExtension.findFirst({ where: { teamId, form: "topic" }, orderBy: { createdAt: "desc" } }),
  ]);
  return { team, mentor: team.requests[0].mentor.name, members: members.map((m) => m.user.name), topics, signedForm, files, form, extension };
}

// The admin's view: each team's approved topic and signed form.
export const approvalStatus = ({ scope }: Viewer) =>
  db.team.findMany({
    where: scope,
    select: {
      id: true,
      githubUrl: true,
      topics: { where: { status: "approved" }, select: { title: true } },
      uploads: { where: { topicId: null, contributionId: null, project: false, ready: true }, select: { id: true, name: true } },
    },
  });
