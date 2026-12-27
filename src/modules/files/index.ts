import { randomUUID } from "node:crypto";
import type { Prisma, Upload } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/modules/allocation/store";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { assertReviewOpen, type ReviewNumber } from "@/modules/reviews";
import { assertOpen, changed, editableTopic, record } from "@/modules/topics";
import { teamAccess, withTeam, type AccessTeam } from "@/modules/topics/access";
import { MAX_FILES } from "./rules";
import { downloadUrl, remove, stored, uploadUrl } from "./storage";

// An upload that was started but never finished stops counting once its URL has long expired.
const PENDING_MS = 10 * 60_000;

const tooMany = () => new HttpError(409, `At most ${MAX_FILES} files`);

// Where a file hangs: a topic, a review entry, or neither (the signed approval form).
type Target = { topicId: string | null; contributionId: string | null };

// Review files: the entry's owner or the leader, while the review is open.
async function assertEntry(tx: Prisma.TransactionClient, viewer: Viewer, team: AccessTeam, contributionId: string) {
  const entry = await tx.contribution.findFirst({
    where: { id: contributionId, review: { teamId: team.id } },
    include: { review: true },
  });
  if (!entry) throw new HttpError(404, "Entry not found");
  await assertReviewOpen(tx, viewer, team.id, entry.review.number as ReviewNumber);
  if (entry.userId !== viewer.user.id && team.leaderId !== viewer.user.id) {
    throw new HttpError(403, "Only the team leader can edit someone else's entry");
  }
}

async function assertCanUpload(tx: Prisma.TransactionClient, viewer: Viewer, team: AccessTeam, { topicId, contributionId }: Target) {
  if (contributionId) {
    await assertEntry(tx, viewer, team, contributionId);
  } else if (topicId) {
    await assertOpen(tx, viewer, team.id);
    await editableTopic(tx, team.id, topicId);
  } else {
    if (team.leaderId !== viewer.user.id) throw new HttpError(403, "Only the team leader can upload the signed form");
    if (!(await tx.topic.count({ where: { teamId: team.id, status: "approved" } }))) {
      throw new HttpError(409, "A topic must be approved first");
    }
  }
}

export async function startUpload(
  viewer: Viewer,
  { teamId, topicId, contributionId, name, type, size }: Target & { teamId: string; name: string; type: string; size: number },
) {
  if (topicId && contributionId) throw new HttpError(400, "Invalid request");
  const key = `${teamId}/${randomUUID()}`;
  const url = await uploadUrl(key, type, size);
  const { id } = await withTeam(viewer, teamId, async (tx, team) => {
    await assertCanUpload(tx, viewer, team, { topicId, contributionId });
    if (topicId || contributionId) {
      const since = new Date(Date.now() - PENDING_MS);
      const used = await tx.upload.count({ where: { teamId, topicId, contributionId, OR: [{ ready: true }, { createdAt: { gt: since } }] } });
      if (used >= MAX_FILES) throw tooMany();
    }
    return tx.upload.create({ data: { teamId, topicId, contributionId, key, name, type, size } });
  });
  return { id, url };
}

// The department only here: teamAccess decides which cycles a person can read.
async function findUpload({ scope }: Viewer, id: string) {
  const upload = await db.upload.findFirst({ where: { id, team: { departmentId: scope.departmentId } } });
  if (!upload) throw new HttpError(404, "File not found");
  return upload;
}

// Called after the browser's PUT. Trusts what storage holds, not what the browser claimed.
export async function finishUpload(viewer: Viewer, id: string) {
  const upload = await findUpload(viewer, id);
  const { teamId, topicId, contributionId, key, name } = upload;
  const signedForm = !topicId && !contributionId;
  await teamAccess(viewer, teamId);
  const found = await stored(key);
  if (!found) throw new HttpError(409, "The file did not arrive. Try again");
  if (found.size !== upload.size || found.type !== upload.type) {
    await discard(upload);
    throw new HttpError(400, "The uploaded file does not match");
  }
  const replaced = await withTeam(viewer, teamId, async (tx, team) => {
    await assertCanUpload(tx, viewer, team, { topicId, contributionId });
    // Rechecked here: an upload that stopped counting while pending could otherwise be finished as a sixth.
    if (!signedForm && (await tx.upload.count({ where: { teamId, topicId, contributionId, ready: true } })) >= MAX_FILES) throw tooMany();
    const old = signedForm
      ? await tx.upload.findFirst({ where: { teamId, topicId: null, contributionId: null, ready: true, id: { not: id } } })
      : null;
    if (old) await tx.upload.delete({ where: { id: old.id } });
    const { count } = await tx.upload.updateMany({ where: { id, ready: false }, data: { ready: true } });
    if (!count) throw new HttpError(409, "This file is already saved");
    if (topicId) {
      await tx.topic.update({ where: { id: topicId }, data: changed });
      await record(tx, viewer, topicId, "file_added", { name });
    } else if (signedForm) {
      await audit(tx, viewer.scope.cycleId, viewer.user.id, "signedForm.uploaded", { teamId, name, replaced: old?.name ?? null });
    }
    return old;
  });
  if (replaced) await remove(replaced.key);
}

async function discard({ id, key }: Upload) {
  await db.upload.deleteMany({ where: { id } });
  await remove(key);
}

export async function removeAttachment(viewer: Viewer, id: string) {
  const upload = await findUpload(viewer, id);
  const { teamId, topicId, contributionId, name, key } = upload;
  await withTeam(viewer, teamId, async (tx, team) => {
    if (contributionId) {
      await assertEntry(tx, viewer, team, contributionId);
      await tx.upload.delete({ where: { id } });
      return;
    }
    if (!topicId) throw new HttpError(409, "Upload a new signed form to replace this one");
    await assertOpen(tx, viewer, teamId);
    await editableTopic(tx, teamId, topicId);
    await tx.upload.delete({ where: { id } });
    await tx.topic.update({ where: { id: topicId }, data: changed });
    await record(tx, viewer, topicId, "file_removed", { name });
  });
  await remove(key);
}

// The team and its mentor read every file; the department admin reads only the signed form.
export async function fileUrl(viewer: Viewer, id: string) {
  const upload = await findUpload(viewer, id);
  if (!upload.ready) throw new HttpError(404, "File not found");
  const signedForm = !upload.topicId && !upload.contributionId;
  // Anyone else, including an admin who mentors this team, needs team access.
  if (!(signedForm && viewer.user.role === "super_admin")) await teamAccess(viewer, upload.teamId);
  return downloadUrl(upload.key, upload.name);
}
