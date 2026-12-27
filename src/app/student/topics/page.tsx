import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { TopicsView } from "@/components/topics/topics-view";
import { pageViewer } from "@/modules/auth/page-viewer";
import { findTeam } from "@/modules/teams";
import { topicPage } from "@/modules/topics";

export default async function StudentTopicsPage() {
  const viewer = await pageViewer("student");
  const team = await findTeam(viewer);
  if (!team?.requests.some((r) => r.status === "accepted")) redirect("/student");
  return (
    <Shell viewer={viewer} title="Topics and chat" back={{ href: "/student", label: "Back to team" }}>
      <TopicsView data={await topicPage(viewer, team.id)} viewer={viewer} />
    </Shell>
  );
}
