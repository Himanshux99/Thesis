import Link from "next/link";
import { redirect } from "next/navigation";
import { Panel, Status } from "@/components/blocks";
import { Matches, SearchInput, SearchProvider, WhenNotSearching } from "@/components/live-search";
import { PrintButton } from "@/components/print-button";
import { Shell } from "@/components/shell";
import { buttonVariants } from "@/components/ui/button";
import { pageViewer } from "@/modules/auth/page-viewer";
import { mentorOverview, type Overview } from "@/modules/overview";

export default async function MentorsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const q = (await searchParams).q ?? "";
  const { mentors, unmatched } = await mentorOverview(viewer);
  const teams = mentors.flatMap((m) => m.teams);
  const stats = [
    ["Mentors with teams", mentors.filter((m) => m.teams.length).length],
    ["Teams with a mentor", teams.length],
    ["Topics approved", teams.filter((t) => t.topicStatus === "Approved").length],
    ["Projects completed", teams.filter((t) => t.reviews.every((r) => r.done)).length],
  ] as const;

  return (
    <Shell viewer={viewer} title="Mentors and teams">
      <SearchProvider initial={q}>
      <div className="flex flex-wrap gap-2 print:hidden">
        <a href="/api/admin/export" download className={buttonVariants({ variant: "outline" })}>
          Download CSV
        </a>
        <PrintButton />
        <SearchInput className="w-full sm:w-72" aria-label="Find a mentor or team" placeholder="Mentor, team, student or title" />
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <dd className="text-2xl font-semibold">{value}</dd>
            <dt className="text-sm text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>
      <Matches
        className="flex flex-col gap-4 empty:hidden"
        empty={<p role="status">No mentor or team matches.</p>}
        items={mentors.map((mentor) => ({
          key: mentor.id,
          text: `${mentor.name} ${mentor.teams.map((t) => `${t.code} ${t.groupId ?? ""} ${t.title ?? ""} ${t.members.map((s) => s.name).join(" ")}`).join(" ")}`,
          node: (
            <Panel
              data-testid={`mentor-${mentor.name}`}
              title={mentor.name}
              aside={<span className="text-sm text-muted-foreground">{mentor.teams.length} teams</span>}
            >
              <p className="text-sm break-words">{[mentor.email, mentor.domains].filter(Boolean).join(" | ")}</p>
              <p className="text-sm text-muted-foreground">
                Demand: {mentor.first} first choices, {mentor.ranked} choices in all, {mentor.declined} declined or missed.
              </p>
              <Teams teams={mentor.teams} />
            </Panel>
          ),
        }))}
      />
      {unmatched.length > 0 && (
        <WhenNotSearching>
          <Panel title={`Teams without a mentor (${unmatched.length})`}>
            <Teams teams={unmatched} />
          </Panel>
        </WhenNotSearching>
      )}
      </SearchProvider>
    </Shell>
  );
}

function Teams({ teams }: { teams: Overview["unmatched"] }) {
  return (
    <ul className="flex flex-col divide-y empty:hidden">
      {teams.map((team) => (
        <li key={team.id} className="flex flex-col gap-1 py-3 break-words">
          <p className="font-medium">
            {team.mentorId ? (
              <Link href={`/admin/teams/${team.id}`} className="underline underline-offset-4">
                {team.groupId ?? team.code}
              </Link>
            ) : (
              (team.groupId ?? team.code)
            )}
          </p>
          <p className="text-sm">
            {team.members.map((m) => `${m.name}${m.rollNumber ? ` (${m.rollNumber})` : ""}${m.name === team.leader ? ", leader" : ""}`).join("; ")}
          </p>
          <p className="text-sm text-muted-foreground">
            Topic: {team.title || team.topicStatus}
          </p>
          <p className="flex flex-wrap gap-1">
            {team.reviews.map((r) => (
              <Status key={r.name} tone={r.done ? "done" : "neutral"}>
                {r.name}: {r.text}
              </Status>
            ))}
          </p>
        </li>
      ))}
    </ul>
  );
}
