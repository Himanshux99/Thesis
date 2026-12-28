import { ApiForm } from "@/components/api-form";
import { ReviewsView } from "@/components/reviews/reviews-view";
import { TopicsView } from "@/components/topics/topics-view";
import type { Viewer } from "@/modules/auth/guard";
import type { reviewPage } from "@/modules/reviews";
import type { topicPage } from "@/modules/topics";

// One team as its mentor, or the admin acting as one, works on it.
export function TeamWork({
  data,
  reviews,
  viewer,
  home,
}: {
  data: Awaited<ReturnType<typeof topicPage>>;
  reviews: Awaited<ReturnType<typeof reviewPage>>;
  viewer: Viewer;
  home: string;
}) {
  return (
    <>
      <ReviewsView data={reviews} viewer={viewer} />
      <TopicsView data={data} viewer={viewer} />
      {/* Matches are changed in the batch on screen only. */}
      {data.team.cycleId === viewer.scope.cycleId && data.team.cycle.active && (
        <ApiForm
          url="/api/mentor/remove"
          label="Remove this team from its mentor"
          variant="destructive"
          compact
          goTo={home}
          done="Team removed"
          confirm="Remove this team from its mentor? It moves to its next choice if a round is still open, otherwise to manual matching."
        >
          <input type="hidden" name="teamId" value={data.team.id} />
        </ApiForm>
      )}
    </>
  );
}
