import { MessageSquareIcon } from "@/components/icons/message-square";
import { Empty, LINK } from "@/components/blocks";
import { MeetLink } from "@/components/meet-link";
import { ChatColumns } from "@/components/topics/chat-columns";
import { ReviewsView } from "@/components/reviews/reviews-view";
import { Shell } from "@/components/shell";
import Link from "next/link";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { AutoRefresh } from "@/components/auto-refresh";
import { pageViewer } from "@/modules/auth/page-viewer";
import { reviewPage } from "@/modules/reviews";
import { findTeam } from "@/modules/teams";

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
      <AutoRefresh poll />
      <ChatColumns teamId={team.id} meet={<MeetLink url={team.meetLink} teamId={team.id} canSet={!viewer.readOnly && team.leaderId === viewer.user.id} />}>
        <ReviewsView data={await reviewPage(viewer, team.id)} viewer={viewer} />
      </ChatColumns>
    </Shell>
  );
}
