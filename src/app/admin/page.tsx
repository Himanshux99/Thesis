import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Empty, Panel, Status, type Tone } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { SearchInput, SearchProvider, UrgentFirst } from "@/components/live-search";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { advanceExpired, getCycle } from "@/modules/allocation";
import { adminOverview } from "@/modules/allocation/admin";
import { pageViewer } from "@/modules/auth/page-viewer";
import { formationClosed, needsApproval } from "@/modules/teams";
import { approvalStatus } from "@/modules/topics";
import { listExtensions } from "@/modules/workflow";
import { FORM_LABELS, type Form } from "@/modules/workflow/forms";

const GRID = "grid items-start gap-4 lg:grid-cols-2";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const [, extensions, approvals] = await Promise.all([
    advanceExpired(viewer.scope),
    listExtensions(viewer),
    approvalStatus(viewer),
  ]);
  const [cycle, { teams, mentors }] = await Promise.all([getCycle(viewer), adminOverview(viewer)]);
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
                  ? ["Ranked, ready", "neutral", false]
                  : ["Needs to rank again", "wait", false];
    return { team, accepted, pending, incomplete, status, tone, urgent };
  });
  const q = (await searchParams).q ?? "";

  const card = ({ team, accepted, pending, incomplete, status, tone, urgent }: (typeof rows)[number]) => {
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
    return (
      <Panel
        key={team.id}
        data-testid={`team-${team.code}`}
        title={<span className="font-mono tracking-wider">{team.code}</span>}
        aside={team.groupId && <span className="text-muted-foreground">Group {team.groupId}</span>}
      >
        <Status tone={tone}>{status}</Status>
        <p className="break-words">{team.members.map((m) => m.user.name).join(", ")}</p>
        {info?.topics.map((topic) => (
          <p key={topic.title} className="break-words">
            Topic: {topic.title}
          </p>
        ))}
        {info?.uploads.map((file) => (
          <a key={file.id} href={`/api/files/${file.id}`} className="break-all underline underline-offset-4">
            Signed form: {file.name}
          </a>
        ))}
        {info?.githubUrl && (
          <a href={info.githubUrl} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-4">
            {info.githubUrl}
          </a>
        )}
        {accepted && (
          <Link href={`/admin/teams/${team.id}`} className="w-fit font-medium underline underline-offset-4">
            Open team: topics, chat and reviews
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
        {urgent
          ? actions
          : actions && (
              <details>
                <summary className="cursor-pointer py-1 font-medium">Admin actions</summary>
                <div className="pt-2">{actions}</div>
              </details>
            )}
      </Panel>
    );
  };

  const items = rows.map((row) => ({
    key: row.team.id,
    text: `${row.team.code} ${row.team.groupId ?? ""} ${row.team.members.map((m) => `${m.user.name} ${m.user.rollNumber ?? ""}`).join(" ")}`,
    urgent: row.urgent,
    node: card(row),
  }));

  return (
    <Shell viewer={viewer} title="Teams">
      <div className="flex flex-col gap-2">
        <h2 className="font-semibold">
          Teams: {matched} of {teams.length} have a mentor
        </h2>
        <div aria-hidden="true" className="h-2 max-w-sm overflow-hidden rounded-full bg-input/60">
          <div className="h-full bg-primary" style={{ width: `${teams.length ? (matched / teams.length) * 100 : 0}%` }} />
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
      {!teams.length && (
        <Empty icon={UsersRoundIcon} title="No teams yet">
          Teams appear here as students create them. Set the formation deadline under Forms & timeline.
        </Empty>
      )}
      {teams.length > 0 && (
        <SearchProvider initial={q}>
          <SearchInput className="max-w-sm" aria-label="Find a team" placeholder="Team code, student or roll number" />
          <UrgentFirst urgent={items.filter((i) => i.urgent)} rest={items.filter((i) => !i.urgent)} className={GRID} />
        </SearchProvider>
      )}
    </Shell>
  );
}
