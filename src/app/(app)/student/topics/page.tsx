import { AutoRefresh } from "@/components/auto-refresh";
import { Empty, LINK } from "@/components/blocks";
import { Shell } from "@/components/shell";
import Link from "next/link";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { TopicsView } from "@/components/topics/topics-view";
import { pageViewer } from "@/modules/auth/page-viewer";
import { findTeam } from "@/modules/teams";
import { topicPage } from "@/modules/topics";

export default async function StudentTopicsPage() {
  const viewer = await pageViewer("student");
  const team = await findTeam(viewer);
  if (!team?.requests.some((r) => r.status === "accepted")) {
    return (
      <Shell viewer={viewer} title="Topics and chat">
        <Empty icon={GraduationCapIcon} title="Opens once your team has a mentor">
          <Link href="/student" className={LINK}>Home</Link> shows where your team is.
        </Empty>
      </Shell>
    );
  }
  return (
    <Shell viewer={viewer} title="Topics and chat" back={{ href: "/student", label: "Back to team" }}>
      <AutoRefresh poll />
      <TopicsView data={await topicPage(viewer, team.id)} viewer={viewer} />
    </Shell>
  );
}
