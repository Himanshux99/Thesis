import { UsersRoundIcon } from "@/components/icons/users-round";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Initials, LINK, Panel, Stats, Status, SURFACE } from "@/components/blocks";
import { CheckIcon } from "@/components/icons/check";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { Matches, SearchInput, SearchProvider, WhenNotSearching } from "@/components/live-search";
import { PrintButton } from "@/components/print-button";
import { Shell } from "@/components/shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pageViewer } from "@/modules/auth/page-viewer";
import { mentorOverview, type Overview } from "@/modules/overview";

export default async function MentorsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const q = (await searchParams).q ?? "";
  const { mentors, unmatched } = await mentorOverview(viewer);
  const teams = mentors.flatMap((m) => m.teams);
  const stats = [
    ["Mentors with teams", mentors.filter((m) => m.teams.length).length, GraduationCapIcon],
    ["Teams with a mentor", teams.length, UsersRoundIcon],
    ["Topics approved", teams.filter((t) => t.topicStatus === "Approved").length, CheckIcon],
    ["Projects completed", teams.filter((t) => t.reviews.every((r) => r.done)).length, ClipboardCheckIcon],
  ] as const;

  return (
    <SearchProvider key={viewer.scope.cycleId} initial={q}>
      <Shell
        viewer={viewer}
        title="Mentors and teams"
        actions={
          <>
            <a href="/api/admin/export" download className={buttonVariants({ variant: "outline", size: "sm" })}>
              Download CSV
            </a>
            <PrintButton />
          </>
        }
      >
        <Stats items={stats} />
        <SearchInput className="print:hidden" aria-label="Find a mentor or team" placeholder="Mentor, team, student or title" />
        <Matches
          className="grid items-stretch gap-3.5 empty:hidden md:grid-cols-2 xl:grid-cols-3 print:block"
          empty={<p role="status">No mentor or team matches.</p>}
          items={mentors.map((mentor) => ({
            key: mentor.id,
            text: `${mentor.name} ${mentor.teams.map((t) => `${t.code} ${t.groupId ?? ""} ${t.title ?? ""} ${t.members.map((s) => s.name).join(" ")}`).join(" ")}`,
            node: (
              <article data-testid={`mentor-${mentor.name}`} className={cn(SURFACE, "flex h-full flex-col gap-3 p-4")}>
                <div className="flex gap-3">
                  <Initials name={mentor.name.replace(/^(Dr|Prof)\.? /, "")} />
                  <div className="min-w-0 break-words">
                    <h2 className="font-medium">{mentor.name}</h2>
                    <p className="text-sm text-muted-foreground">{mentor.email}</p>
                  </div>
                </div>
                <p className="flex flex-wrap gap-1.5 text-sm">
                  {mentor.domains ? mentor.domains.split("; ").map((d) => <Status key={d}>{d}</Status>) : <span className="text-muted-foreground">No expertise added</span>}
                </p>
                <p className="flex flex-wrap gap-1.5">
                  <Status tone={mentor.teams.length ? "done" : "neutral"}>{mentor.teams.length} teams</Status>
                  {mentor.teams.map((t) => (
                    <Status key={t.id} tone="accent">
                      {t.groupId ?? t.code}
                    </Status>
                  ))}
                </p>
                <Teams teams={mentor.teams} />
                <dl className="mt-auto grid grid-cols-3 gap-2 border-t pt-3 text-[13px] text-muted-foreground">
                  {[
                    ["First choices", mentor.first],
                    ["All choices", mentor.ranked],
                    ["Declined or missed", mentor.declined],
                  ].map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse justify-end">
                      <dt>{label}</dt>
                      <dd className="text-base font-medium text-foreground tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ),
          }))}
        />
        {unmatched.length > 0 && (
          <WhenNotSearching>
            <Panel title={`Teams without a mentor (${unmatched.length})`}>
              <Unmatched teams={unmatched} />
            </Panel>
          </WhenNotSearching>
        )}
      </Shell>
    </SearchProvider>
  );
}

function Teams({ teams }: { teams: Overview["unmatched"] }) {
  return (
    <ul className="flex flex-col divide-y empty:hidden">
      {teams.map((team) => (
        <li key={team.id} className="flex flex-col gap-1 py-3 break-words">
          <p className="font-medium">
            {team.mentorId ? (
              <Link href={`/admin/teams/${team.id}`} className={LINK}>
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

// A table on wide screens; on a phone each value carries its own heading.
function Unmatched({ teams }: { teams: Overview["unmatched"] }) {
  const columns = ["Group", "Members", "Topic", ...teams[0].reviews.map((r) => r.name)];
  const row = "grid gap-x-3 gap-y-1.5 px-3 py-3 md:grid-cols-[72px_minmax(0,2fr)_repeat(4,minmax(0,1fr))]";
  return (
    <div>
      <div aria-hidden="true" className={cn(row, "rounded-lg border bg-[#f1f1f1] py-2.5 text-[13.5px] font-medium max-md:hidden")}>
        {columns.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <ul className="divide-y">
        {teams.map((team) => (
          <li key={team.id} className={row}>
            {[
              <span key="group" className="font-semibold">{team.groupId ?? team.code}</span>,
              team.members.map((m) => `${m.name}${m.rollNumber ? ` (${m.rollNumber})` : ""}${m.name === team.leader ? ", leader" : ""}`).join("; "),
              team.title || team.topicStatus,
              ...team.reviews.map((r) => r.text),
            ].map((value, i) => (
              <div key={columns[i]} className="flex min-w-0 gap-2.5 break-words">
                <span className="w-[84px] shrink-0 text-[13.5px] text-muted-foreground md:sr-only">{columns[i]}</span>
                <span className="min-w-0">{value}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
