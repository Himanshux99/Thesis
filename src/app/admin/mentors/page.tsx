import Link from "next/link";
import { redirect } from "next/navigation";
import { Panel, Status } from "@/components/blocks";
import { PrintButton } from "@/components/print-button";
import { Shell } from "@/components/shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pageViewer } from "@/modules/auth/page-viewer";
import { mentorOverview, type Overview } from "@/modules/overview";

export default async function MentorsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const q = (await searchParams).q?.trim() ?? "";
  const { mentors, unmatched } = await mentorOverview(viewer);
  const needle = q.toLowerCase();
  const shown = mentors.filter((m) =>
    `${m.name} ${m.teams.map((t) => `${t.code} ${t.groupId} ${t.title} ${t.members.map((s) => s.name).join(" ")}`).join(" ")}`.toLowerCase().includes(needle),
  );
  const teams = mentors.flatMap((m) => m.teams);
  const stats = [
    ["Mentors with teams", mentors.filter((m) => m.teams.length).length],
    ["Teams with a mentor", teams.length],
    ["Topics approved", teams.filter((t) => t.topicStatus === "Approved").length],
    ["Projects completed", teams.filter((t) => t.reviews.every((r) => r.done)).length],
  ] as const;

  return (
    <Shell viewer={viewer} title="Mentors and teams">
      <div className="flex flex-wrap gap-2 print:hidden">
        <a href="/api/admin/export" download className={buttonVariants({ variant: "outline" })}>
          Download CSV
        </a>
        <PrintButton />
        <form role="search" className="flex gap-2">
          <Input name="q" type="search" defaultValue={q} aria-label="Find a mentor or team" placeholder="Mentor, team, student or title" />
          <Button type="submit" variant="outline">
            Find
          </Button>
        </form>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <dd className="text-2xl font-semibold">{value}</dd>
            <dt className="text-sm text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>
      {shown.map((mentor) => (
        <Panel
          key={mentor.id}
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
      ))}
      {!q && unmatched.length > 0 && (
        <Panel title={`Teams without a mentor (${unmatched.length})`}>
          <Teams teams={unmatched} />
        </Panel>
      )}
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
