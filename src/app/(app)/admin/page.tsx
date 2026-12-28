import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Empty, Initials, LINK, Panel, Stat, Status, SURFACE, type Tone } from "@/components/blocks";
import { Folder, Gauge } from "@/components/dashboard";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { LinkPending } from "@/components/link-pending";
import { Shell } from "@/components/shell";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { SearchInput, SearchProvider, UrgentFirst } from "@/components/live-search";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { advanceExpired, getCycle } from "@/modules/allocation";
import { adminOverview } from "@/modules/allocation/admin";
import { cn } from "@/lib/utils";
import { showTime } from "@/lib/time";
import { pageViewer } from "@/modules/auth/page-viewer";
import { formationClosed, needsApproval } from "@/modules/teams";
import { listUnteamed } from "@/modules/teams/admin";
import { approvalStatus } from "@/modules/topics";
import { listExtensions } from "@/modules/workflow";
import { FORM_LABELS, type Form } from "@/modules/workflow/forms";
import { RowActions } from "./row-actions";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const [, extensions, approvals] = await Promise.all([
    advanceExpired(viewer.scope),
    listExtensions(viewer),
    approvalStatus(viewer),
  ]);
  const [cycle, { teams, mentors }, unteamed] = await Promise.all([getCycle(viewer), adminOverview(viewer), listUnteamed(viewer)]);
  const approval = new Map(approvals.map((a) => [a.id, a]));
  const started = cycle.allocationStartedAt;
  const matched = teams.filter((t) => t.requests.some((r) => r.status === "accepted")).length;

  const rows = teams.map((team) => {
    const accepted = team.requests.find((r) => r.status === "accepted");
    const pending = team.requests.find((r) => r.status === "pending" && started);
    const incomplete = needsApproval(team);
    const [status, tone, urgent]: [string, Tone, boolean] = accepted
      ? [`Mentor: ${accepted.mentor.name}${accepted.rank ? "" : " (manual)"}`, "done", false]
      : pending
        ? [`Waiting for ${pending.mentor.name}, round ${pending.round}`, "neutral", false]
        : incomplete
          ? ["Needs approval (under 3 members)", "wait", true]
          : !team.lockedAt
            ? formationClosed(cycle)
              ? ["Needs approval (not locked by the deadline)", "wait", true]
              : ["Not locked", "neutral", false]
            : started
              ? ["Unmatched: match manually", "bad", true]
              : !team.preferences.length
                ? ["Has not ranked mentors", "neutral", false]
                : team.preferences.length === cycle.mentorsToRank
                  ? ["Ranked, ready", "wait", false]
                  : ["Needs to rank again", "wait", false];
    return { team, accepted, pending, incomplete, status, tone, urgent };
  });
  const q = (await searchParams).q ?? "";

  const teamRow = ({ team, accepted, pending, incomplete, status, tone, urgent }: (typeof rows)[number]) => {
    const canApprove = (incomplete || !team.lockedAt) && !accepted;
    const canMatch = !accepted && !!team.lockedAt;
    const actions = (canApprove || canMatch) && (
      <div className="flex flex-col gap-3">
        {canApprove && (
          <ApiForm url="/api/admin/approve" label="Approve team" variant="outline" done="Team approved" confirm="Approve this team? It will be locked.">
            <input type="hidden" name="teamId" value={team.id} />
          </ApiForm>
        )}
        {canMatch && (
          <ApiForm url="/api/admin/match" label="Match manually" variant="outline" done="Team matched" confirm="Match this team?">
            <input type="hidden" name="teamId" value={team.id} />
            <Label htmlFor={`match-${team.id}`}>Mentor</Label>
            <NativeSelect id={`match-${team.id}`} name="mentorId" required defaultValue="">
              <NativeSelectOption value="" disabled>
                Choose a mentor
              </NativeSelectOption>
              {mentors.map((m) => (
                <NativeSelectOption key={m.id} value={m.id}>
                  {m.name} ({m.taken}/{cycle.mentorCapacity} taken, {m.first} ranked first)
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </ApiForm>
        )}
      </div>
    );
    const info = approval.get(team.id);
    const names = team.members.map((m) => m.user.name);
    return (
      <div key={team.id} data-testid={`team-${team.code}`} className="grid gap-x-3 gap-y-2 px-3 py-3 text-[14.5px] md:grid-cols-[48px_80px_minmax(0,1.2fr)_minmax(0,1fr)_92px] md:items-center">
        <Cell label="Group">{team.groupId ?? "-"}</Cell>
        <Cell label="Team code">
          <span className="font-semibold tracking-wide">{team.code}</span>
        </Cell>
        <Cell label="Members">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex shrink-0 -space-x-2 max-lg:hidden">
              {names.map((name) => (
                <Initials key={name} name={name} className="size-7 border-2 border-card text-[11px]" />
              ))}
            </span>
            <span className="min-w-0 text-[13.5px] break-words text-muted-foreground">{names.join(", ")}</span>
          </span>
        </Cell>
        <Cell label="Status">
          <Status tone={tone}>{status}</Status>
        </Cell>
        {actions ? (
          <RowActions label={canMatch ? "Match" : "Approve"} open={urgent}>
            {actions}
          </RowActions>
        ) : (
          <span className="max-md:hidden" />
        )}
        <div className="flex min-w-0 flex-col items-start gap-2 text-sm empty:hidden md:col-span-full">
        {info?.topics.map((topic) => (
          <p key={topic.title} className="break-words">
            Topic: {topic.title}
          </p>
        ))}
        {info?.uploads.map((file) => (
          <a key={file.id} href={`/api/files/${file.id}`} className={cn(LINK, "break-all")}>
            Signed form: {file.name}
          </a>
        ))}
        {info?.githubUrl && (
          <a href={info.githubUrl} target="_blank" rel="noopener noreferrer" className={cn(LINK, "break-all")}>
            {info.githubUrl}
          </a>
        )}
        {accepted && (
          <Link href={`/admin/teams/${team.id}`} className={cn(LINK, "flex w-fit items-center gap-2")}>
            Open team: topics, chat and reviews
            <LinkPending />
          </Link>
        )}
        {pending && !viewer.readOnly && (
          <div className="flex flex-wrap gap-2">
            <ApiForm
              url={`/api/mentor/requests/${pending.id}/accept`}
              label="Accept for mentor"
              variant="outline"
              compact
              done="Team accepted"
              confirm={`Accept this team for ${pending.mentor.name}?`}
            />
            <ApiForm
              url={`/api/mentor/requests/${pending.id}/reject`}
              label="Reject for mentor"
              variant="ghost"
              compact
              done="Request rejected"
              confirm={`Reject this team for ${pending.mentor.name}? It moves to its next choice.`}
            />
          </div>
        )}
        </div>
      </div>
    );
  };

  const items = rows.map((row) => ({
    key: row.team.id,
    text: `${row.team.code} ${row.team.groupId ?? ""} ${row.team.members.map((m) => `${m.user.name} ${m.user.rollNumber ?? ""}`).join(" ")}`,
    urgent: row.urgent,
    node: teamRow(row),
  }));

  const total = teams.length;
  const ranked = teams.filter((t) => t.preferences.length).length;
  const teamed = teams.reduce((sum, t) => sum + t.members.length, 0);
  const ready = rows.filter((r) => !r.accepted && r.team.preferences.length === cycle.mentorsToRank).length;
  const now = new Date();
  const round = cycle.rounds.find((r) => r.deadline > now) ?? cycle.rounds.at(-1);
  const coming = [
    { title: "Team formation", color: "#f7960f", date: cycle.formationDeadline, done: teamed, all: teamed + unteamed.length, what: "students in teams" },
    { title: "Mentor ranking", color: "#8f74e0", date: cycle.rankingDeadline, done: ranked, all: total, what: "teams ranked" },
    { title: `Allocation round ${round?.number ?? 1}`, color: "#2f7bf6", date: round?.deadline, done: matched, all: total, what: "teams matched" },
  ];

  return (
    <SearchProvider key={viewer.scope.cycleId} initial={q}>
      <Shell
        viewer={viewer}
        title="Teams"
        subtitle={`${matched} of ${total} have a mentor`}
        actions={total > 0 && <SearchInput className="w-full sm:w-[320px]" aria-label="Find a team" placeholder="Team code, student or roll number" />}
      >
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_270px]">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Total teams" value={total} icon={UsersRoundIcon} />
              <Stat label="With a mentor" value={matched} icon={GraduationCapIcon} />
              <Stat label="Ranked mentors" value={ranked} icon={ClipboardCheckIcon} />
              <Stat label="Unteamed" value={unteamed.length} icon={UserPlusIcon}>
                <Link href="/admin/students" className={LINK}>
                  See students
                </Link>
              </Stat>
            </div>
            <div>
              <h2 className="mt-1 mb-2.5 text-[15.5px] font-medium">Coming up</h2>
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {coming.map(({ date, ...item }) => (
                  <Folder key={item.title} {...item} when={date ? `${date <= now ? "Ended" : "Ends"} ${showTime(date)}` : "No deadline set"} />
                ))}
              </div>
            </div>

            {extensions.map((extension) => (
        <Panel
          key={extension.id}
          aside={<Status tone="wait">Extension request</Status>}
          title={
            <>
              {FORM_LABELS[extension.form as Form]} extension, team <span className="font-mono">{extension.team.code}</span>
            </>
          }
        >
          <p className="break-words">{extension.reason}</p>
          <ApiForm url={`/api/admin/extensions/${extension.id}`} label="Approve extension" done="Extension approved">
            <input type="hidden" name="decision" value="approve" />
            <Label htmlFor={`extend-${extension.id}`}>New deadline in IST</Label>
            <Input id={`extend-${extension.id}`} name="deadline" type="datetime-local" required />
          </ApiForm>
          <ApiForm
            url={`/api/admin/extensions/${extension.id}`}
            label="Reject extension"
            variant="outline"
            done="Extension rejected"
            confirm="Reject this request?"
          >
            <input type="hidden" name="decision" value="reject" />
            <input type="hidden" name="deadline" value="" />
          </ApiForm>
        </Panel>
            ))}
            {!total && (
              <Empty icon={UsersRoundIcon} title="No teams yet">
                Teams appear here as students create them. Set the formation deadline under Forms & timeline.
              </Empty>
            )}
            {total > 0 && (
              <div className={cn(SURFACE, "flex flex-col gap-3 p-4 sm:p-5")}>
                <h2 className="text-[17px] font-medium tracking-tight">Teams overview</h2>
                <div aria-hidden="true" className="grid grid-cols-[56px_80px_minmax(0,1.2fr)_minmax(0,1fr)] gap-x-3 rounded-lg border bg-[#f1f1f1] px-3 py-2.5 text-[13.5px] font-medium max-md:hidden">
                  <span>Group</span>
                  <span>Team code</span>
                  <span>Members</span>
                  <span>Status</span>
                  <span>Actions</span>
                </div>
                <UrgentFirst urgent={items.filter((i) => i.urgent)} rest={items.filter((i) => !i.urgent)} className="flex flex-col divide-y" />
              </div>
            )}
          </div>
          <aside className="max-xl:order-first">
            <Gauge
              total={total}
              segments={[
                { label: "Has not ranked", value: total - matched - ready, color: "#d2d2d2" },
                { label: "Ranked, ready", value: ready, color: "#f7960f" },
                { label: "Has a mentor", value: matched, color: "#0b9d58" },
              ]}
            />
          </aside>
        </div>
      </Shell>
    </SearchProvider>
  );
}

// One column of a team's row; on a phone it carries its own heading.
function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="w-[84px] shrink-0 text-[13.5px] text-muted-foreground md:sr-only">{label}</span>
      {children}
    </div>
  );
}
