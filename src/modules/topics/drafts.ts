import { HttpError, type Viewer } from "@/modules/auth/guard";
import { db } from "@/lib/db";
import { withTeam } from "./access";
import { assertOpen, type TopicInput } from "./index";

// Nothing here is logged or announced until the draft is submitted as a topic.
export const saveDraft = (viewer: Viewer, teamId: string, id: string | undefined, input: TopicInput) =>
  withTeam(viewer, teamId, async (tx) => {
    await assertOpen(tx, viewer, teamId);
    if (!id) return { id: (await tx.topicDraft.create({ data: { teamId, ...input } })).id };
    const { count } = await tx.topicDraft.updateMany({ where: { id, teamId }, data: input });
    if (!count) throw new HttpError(404, "This draft was submitted or deleted. Copy your text before closing");
    return { id };
  });

export async function deleteDraft(viewer: Viewer, id: string) {
  const draft = await db.topicDraft.findFirst({ where: { id, team: { departmentId: viewer.scope.departmentId } }, select: { teamId: true } });
  if (!draft) throw new HttpError(404, "Draft not found");
  await withTeam(viewer, draft.teamId, (tx) => tx.topicDraft.deleteMany({ where: { id } }));
}
