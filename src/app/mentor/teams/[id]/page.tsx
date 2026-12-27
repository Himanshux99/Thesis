import { notFound } from "next/navigation";
import { ReviewsView } from "@/components/reviews/reviews-view";
import { Shell } from "@/components/shell";
import { TopicsView } from "@/components/topics/topics-view";
import { HttpError } from "@/modules/auth/guard";
import { pageViewer } from "@/modules/auth/page-viewer";
import { reviewPage } from "@/modules/reviews";
import { topicPage } from "@/modules/topics";

export default async function MentorTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await pageViewer("mentor");
  const { id } = await params;
  const [data, reviews] = await Promise.all([topicPage(viewer, id), reviewPage(viewer, id)]).catch((error) => {
    if (error instanceof HttpError) notFound();
    throw error;
  });
  // The banner follows this team's batch, which need not be the selected one.
  return (
    <Shell viewer={{ ...viewer, readOnly: !data.team.cycle.active }} title={`Team ${data.team.groupId ?? data.team.code}`} back={{ href: "/mentor", label: "Back to teams" }}>
      <ReviewsView data={reviews} viewer={viewer} />
      <TopicsView data={data} viewer={viewer} />
    </Shell>
  );
}
