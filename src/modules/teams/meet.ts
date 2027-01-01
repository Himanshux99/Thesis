import { audit } from "@/modules/allocation/store";
import { HttpError, type Viewer } from "@/modules/auth/guard";
import { withTeam } from "@/modules/topics/access";
import type { ReviewNumber } from "@/modules/workflow/forms";

export async function saveMeetLink(viewer: Viewer, teamId: string, number: ReviewNumber | undefined, url: string) {
  await withTeam(viewer, teamId, async (tx, team) => {
    // `withTeam` already limits staff to the accepted mentor and the admin.
    if (viewer.user.role === "student" && team.leaderId !== viewer.user.id) throw new HttpError(403, "Only the team leader can do this");
    const meetLink = url || null;
    if (number) {
      const { count } = await tx.review.updateMany({ where: { teamId, number }, data: { meetLink } });
      if (!count) throw new HttpError(409, "Write an entry for this review first");
    } else {
      await tx.team.update({ where: { id: teamId }, data: { meetLink } });
    }
    await audit(tx, team.cycleId, viewer.user.id, "meetLink.saved", { teamId, number: number ?? null, url: meetLink });
  });
}
