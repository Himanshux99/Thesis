import { ApiForm } from "@/components/api-form";
import { RepoCard, ReviewPanel } from "@/components/reviews/reviews-view";
import { TeamTabs } from "@/components/team-tabs";
import { MeetLink } from "@/components/meet-link";
import { ChatColumns } from "@/components/topics/chat-columns";
import { TopicsView } from "@/components/topics/topics-view";
import type { Viewer } from "@/modules/auth/guard";
import type { reviewPage } from "@/modules/reviews";
import type { topicPage } from "@/modules/topics";
import { reviewName } from "@/modules/workflow/forms";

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
  // Open on the review waiting to be marked, if there is one.
  const waiting = reviews.reviews.find((r) => r.data?.status === "submitted");
  return (
    <ChatColumns teamId={data.team.id} title="Chat with the team" meet={<MeetLink url={data.team.meetLink} teamId={data.team.id} canSet={data.team.cycle.active} />}>
      <RepoCard data={reviews} viewer={viewer} />
      <TeamTabs
        key={data.team.id}
        initial={waiting ? reviewName(waiting.number) : "Topic"}
        tabs={[
          { label: "Topic", done: data.topics.some((t) => t.status === "approved"), content: <TopicsView data={data} viewer={viewer} chat={false} /> },
          ...reviews.reviews.map((review) => ({ label: reviewName(review.number), done: review.data?.status === "completed", content: <ReviewPanel data={reviews} viewer={viewer} review={review} /> })),
        ]}
      />
      {/* Matches are changed in the batch on screen only. */}
      {data.team.cycleId === viewer.scope.cycleId && data.team.cycle.active && (
        <ApiForm
          url="/api/mentor/remove"
          label="Remove this team from its mentor"
          variant="danger"
          compact
          goTo={home}
          done="Team removed"
          confirm="Remove this team from its mentor? It moves to its next choice if a round is still open, otherwise to manual matching."
        >
          <input type="hidden" name="teamId" value={data.team.id} />
        </ApiForm>
      )}
    </ChatColumns>
  );
}
