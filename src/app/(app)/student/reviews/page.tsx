import { MessageSquareIcon } from "@/components/icons/message-square";
import { Empty, LINK, Panel } from "@/components/blocks";
import { Chat } from "@/components/topics/chat";
import { ReviewsView } from "@/components/reviews/reviews-view";
import { Shell } from "@/components/shell";
import Link from "next/link";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { pageViewer } from "@/modules/auth/page-viewer";
import { reviewPage } from "@/modules/reviews";
import { findTeam } from "@/modules/teams";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";

export default async function StudentReviewsPage() {
  const viewer = await pageViewer("student");
  const team = await findTeam(viewer);
  if (!team?.requests.some((r) => r.status === "accepted")) {
    return (
      <Shell viewer={viewer} title="Reviews">
        <Empty icon={GraduationCapIcon} title="Opens once your team has a mentor">
          <Link href="/student" className={LINK}>Home</Link> shows where your team is.
        </Empty>
      </Shell>
    );
  }
  return (
    <Shell viewer={viewer} title="Reviews" back={{ href: "/student", label: "Back to team" }}>
      <ReviewsView data={await reviewPage(viewer, team.id)} viewer={viewer} />
      <Panel title="Discussion with your mentor">
        <Chat teamId={team.id} threads={REVIEWS.map((n) => ({ value: `review:${n}`, label: reviewName(n) }))} />
      </Panel>
    </Shell>
  );
}
