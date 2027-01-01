import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { TeamWork } from "@/components/team-work";
import { HttpError } from "@/modules/auth/guard";
import { pageViewer } from "@/modules/auth/page-viewer";
import { reviewPage } from "@/modules/reviews";
import { topicPage } from "@/modules/topics";

export default async function AdminTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await pageViewer("super_admin");
  const { id } = await params;
  const [data, reviews] = await Promise.all([topicPage(viewer, id), reviewPage(viewer, id)]).catch((error) => {
    if (error instanceof HttpError) notFound();
    throw error;
  });
  const shown = { ...viewer, readOnly: !data.team.cycle.active };
  return (
    <Shell viewer={shown} title={`Team ${data.team.groupId ?? data.team.code}`} back={{ href: "/admin", label: "Back to teams" }}>
      <p className="rounded-lg bg-muted px-4 py-3 text-sm font-medium">You are acting as this team&apos;s mentor.</p>
      <TeamWork data={data} reviews={reviews} viewer={shown} home="/admin" />
    </Shell>
  );
}
