import { TagsIcon } from "lucide-react";
import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { LockIcon } from "@/components/icons/lock";
import { CheckIcon } from "@/components/icons/check";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { MessageSquareIcon } from "@/components/icons/message-square";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { UsersRoundIcon } from "@/components/icons/users-round";
import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import { AutoRefresh } from "@/components/auto-refresh";
import { CHECK_ROW, Empty, Initials, LINK, Panel, Status, SURFACE } from "@/components/blocks";
import { CopyButton } from "@/components/copy-button";
import { LinkPending } from "@/components/link-pending";
import { DetailsFields } from "@/components/details-fields";
import { Shell } from "@/components/shell";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { advanceExpired, getCycle, listMentors, rankingClosed } from "@/modules/allocation";
import type { Viewer } from "@/modules/auth/guard";
import { pageViewer } from "@/modules/auth/page-viewer";
import { findTeam, formationClosed, listInvites, needsApproval } from "@/modules/teams";
import { listDivisions, listDomains } from "@/modules/workflow/cycle";
import { InviteSearch } from "./invite-search";
import { MentorPicker } from "./mentor-picker";
import { TopicTurn } from "@/components/topics/turn";
import { topicSummary } from "@/modules/topics";

export default async function StudentPage() {
  const viewer = await pageViewer("student");
  const [, domains, invites] = await Promise.all([advanceExpired(viewer.scope), listDomains(viewer), listInvites(viewer)]);
  // After the deadlines are applied, so these show where the team is now.
  const [team, cycle, mentors] = await Promise.all([findTeam(viewer), getCycle(viewer), listMentors(viewer)]);
  const closed = formationClosed(cycle);
  const accepted = team?.requests.some((r) => r.status === "accepted");
  const topic = team && accepted ? await topicSummary(viewer, team.id) : null;
  const approved = !!topic?.topics.some((t) => t.status === "approved");
  return (
    <Shell viewer={viewer} title="Your project">
      {/* While the team is forming, others change it. Poll only when an answer or an invite is expected. */}
      {!team?.lockedAt && !closed && (
        <AutoRefresh poll={!team || (team.leaderId === viewer.user.id && team.invites.length > 0 && team.members.length < 4)} />
      )}
      {/* More than one batch means they were promoted, so these may have changed. */}
      {viewer.batches.length > 1 && !viewer.readOnly && <Details viewer={viewer} />}
      {topic && (
        <TopicTurn topics={topic.topics} form={topic.form} canAct={!viewer.readOnly && cycle.active}>
          {approved && (!topic.signed || !team?.githubUrl) && (
            <p className="font-medium">Still to do: {[!topic.signed && "upload the signed form", !team?.githubUrl && "add the GitHub link"].filter(Boolean).join(" and ")}.</p>
          )}
          <Link href="/student/topics" className={cn(buttonVariants(), "w-full sm:w-fit")}>
            <MessageSquareIcon aria-hidden="true" />
            Topics and chat
            <LinkPending />
          </Link>
        </TopicTurn>
      )}
      <Progress
        done={[!!team, !!team?.lockedAt, !!accepted || !!team?.preferences.length, !!accepted, approved]}
        deadlines={[
          cycle.formationDeadline &&
            !team?.lockedAt &&
            (closed ? "The team formation deadline has passed." : `Lock your team by ${showTime(cycle.formationDeadline)}.`),
          cycle.rankingDeadline &&
            !cycle.allocationStartedAt &&
            !accepted &&
            (rankingClosed(cycle) ? "The mentor ranking deadline has passed." : `Rank your mentors by ${showTime(cycle.rankingDeadline)}.`),
        ].filter((line) => typeof line === "string")}
      />
      {team ? (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2 lg:*:only:col-span-2">
            <Team team={team} viewer={viewer} closed={closed} />
            <Domains team={team} viewer={viewer} domains={domains} min={cycle.minDomains} />
          </div>
          {team.lockedAt && <Mentor team={team} viewer={viewer} cycle={cycle} mentors={mentors} />}
          {/* Last, so phones reach it after choosing domains. With none set up, locking must not wait for them. */}
          {!team.lockedAt && !closed && team.leaderId === viewer.user.id && (
            <LockTeam team={team} domainsNeeded={domains.some((d) => d.active) ? Math.max(1, cycle.minDomains) : 0} />
          )}
        </>
      ) : closed || viewer.readOnly ? (
        <Empty icon={UsersRoundIcon} title="You are not in a team">
          {viewer.readOnly ? "You had no team in this batch." : "The admin will place you in a team."}
        </Empty>
      ) : (
        <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-2">
          <Invites invites={invites} />
          <Panel title="Start a team">
            <p className="text-muted-foreground">You lead it, and invite up to 3 others with a code or link.</p>
            <ApiForm url="/api/teams" label="Create team" done="Team created" />
          </Panel>
          <Panel title="Join a team">
            <ApiForm url="/api/teams/join" label="Join team" done="You joined the team">
              <Label htmlFor="code">Team code</Label>
              <Input id="code" name="code" autoComplete="off" autoCapitalize="characters" placeholder="6 letters and numbers" required maxLength={20} />
            </ApiForm>
          </Panel>
        </div>
      )}
    </Shell>
  );
}

async function Details({ viewer }: { viewer: Viewer }) {
  const { division, rollNumber } = viewer.user;
  return (
    <details>
      <summary className="cursor-pointer py-2 font-medium">
        Your division and roll number: {division} {rollNumber}
      </summary>
      <ApiForm key={`${division} ${rollNumber}`} url="/api/student/details" label="Save details" done="Details saved" className="max-w-sm">
        <DetailsFields id="own" divisions={await listDivisions(viewer)} division={division} rollNumber={rollNumber} />
      </ApiForm>
    </details>
  );
}

// The steps to an approved topic, in order.
function Progress({ done, deadlines }: { done: boolean[]; deadlines: string[] }) {
  const steps = ["Team", "Lock", "Ranking", "Mentor", "Topic"];
  const current = done.indexOf(false);
  return (
    <div className={cn(SURFACE, "flex flex-col gap-3 p-5")}>
      <ol aria-label="Progress" className="mx-auto mt-1 grid w-full max-w-[720px] grid-cols-5">
        {steps.map((step, i) => (
          <li key={step} aria-current={i === current ? "step" : undefined} className="relative flex flex-col items-center gap-1.5 text-center">
            {i > 0 && <span aria-hidden="true" className={cn("absolute top-4 right-1/2 h-0.5 w-full", done[i - 1] || i === current ? "bg-brand" : "bg-input")} />}
            <span
              className={cn(
                "relative z-10 flex size-[34px] items-center justify-center rounded-full text-sm font-semibold shadow-lift",
                done[i] ? "bg-brand text-white" : "bg-white",
                i === current && "outline-2 outline-brand",
              )}
            >
              {done[i] ? <CheckIcon className="size-4" aria-hidden="true" /> : i + 1}
            </span>
            <span className={cn("text-[13px] sm:text-sm", i === current ? "font-medium" : "text-muted-foreground")}>{step}</span>
            {done[i] && <span className="sr-only">done</span>}
          </li>
        ))}
      </ol>
      {deadlines.map((line) => (
        <p key={line} className="flex items-start justify-center gap-2 text-center font-medium">
          <CalendarDaysIcon className="mt-0.5 text-brand" aria-hidden="true" />
          {line}
        </p>
      ))}
    </div>
  );
}

function Invites({ invites }: { invites: Awaited<ReturnType<typeof listInvites>> }) {
  return invites.map(({ id, team }) => (
    <Panel
      key={id}
      className="ring-2 ring-brand lg:col-span-2"
      title={
        <>
          Invite to team <span className="font-mono">{team.code}</span>
        </>
      }
    >
      <p className="break-words">{team.members.map((m) => m.user.name).join(", ")}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <ApiForm url={`/api/teams/invites/${id}`} label="Accept invite" done="You joined the team">
          <input type="hidden" name="action" value="accept" />
        </ApiForm>
        <ApiForm url={`/api/teams/invites/${id}`} label="Decline" variant="outline" done="Invite declined">
          <input type="hidden" name="action" value="decline" />
        </ApiForm>
      </div>
    </Panel>
  ));
}

type Team = NonNullable<Awaited<ReturnType<typeof findTeam>>>;

function Domains({ team, viewer, domains: all, min }: { team: Team; viewer: Viewer; domains: Awaited<ReturnType<typeof listDomains>>; min: number }) {
  const domains = all.filter((d) => d.active || team.domains.some((chosen) => chosen.id === d.id));
  // Fixed at lock, except that a team locked without any may still choose.
  const canChoose = team.leaderId === viewer.user.id && (!team.lockedAt || !team.domains.length);
  if (!domains.length) return null;
  return (
    <Panel title="Domains">
      {!canChoose ? (
        team.domains.length ? (
          <div className="flex flex-wrap gap-2">
            {team.domains.map((d) => (
              <Status key={d.id}>{d.name}</Status>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground">Not chosen yet. Your leader chooses them.</p>
        )
      ) : (
        <ApiForm key={team.domains.map((d) => d.id).join()} url="/api/teams/domains" label="Save domains" done="Domains saved">
          {!team.lockedAt && <p className="text-muted-foreground">Choose at least {Math.max(1, min)} and save. You need this to lock your team.</p>}
          <div className="grid gap-[7px] sm:grid-cols-2">
            {domains.map((d) => (
              <label key={d.id} className={CHECK_ROW}>
                <input
                  type="checkbox"
                  name="domainIds[]"
                  value={d.id}
                  defaultChecked={team.domains.some((chosen) => chosen.id === d.id)}
                  className="size-4 shrink-0"
                />
                {d.name}
              </label>
            ))}
          </div>
        </ApiForm>
      )}
    </Panel>
  );
}

function Team({ team, viewer, closed }: { team: Team; viewer: Viewer; closed: boolean }) {
  const isLeader = team.leaderId === viewer.user.id;
  const open = !team.lockedAt && !closed;
  const link = `${process.env.BETTER_AUTH_URL ?? ""}/join/${team.code}`;
  return (
    <Panel
      title={
        <>
          Team <span data-testid="team-code" className="font-mono tracking-wider">{team.code}</span>
        </>
      }
      aside={team.lockedAt ? <Status tone="done">{team.groupId ? `Group ${team.groupId}` : "Locked"}</Status> : <Status tone="wait">Not locked</Status>}
    >
      {open && team.members.length < 4 && (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-3">
          <p className="font-medium">Share this link to add members</p>
          <Link href={`/join/${team.code}`} className={cn(LINK, "text-sm break-all")}>
            {link}
          </Link>
          <div className="flex flex-wrap gap-2">
            <CopyButton value={link} label="Copy link" />
            <CopyButton value={team.code} label="Copy code" />
          </div>
        </div>
      )}
      <ul className="flex flex-col divide-y">
        {team.members.map(({ user }) => (
          <li key={user.id} className="flex gap-3 py-3">
            <Initials name={user.name} />
            <div className="min-w-0 flex-1 break-words">
              <p className="font-medium">
                {user.name} {user.id === team.leaderId && <Status tone="accent">Leader</Status>}
              </p>
              <p className="text-muted-foreground">
                {user.email} {user.rollNumber}
              </p>
              {isLeader && open && user.id !== viewer.user.id && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <ApiForm url="/api/teams/leader" label="Make leader" variant="outline" compact done="Leader changed" confirm={`Make ${user.name} the leader?`}>
                    <input type="hidden" name="userId" value={user.id} />
                  </ApiForm>
                  <ApiForm url="/api/teams/remove" label="Remove" variant="ghost" compact done="Member removed" confirm={`Remove ${user.name}?`}>
                    <input type="hidden" name="userId" value={user.id} />
                  </ApiForm>
                </div>
              )}
            </div>
          </li>
        ))}
        {open &&
          Array.from({ length: Math.max(0, 4 - team.members.length) }, (_, i) => (
            <li key={i} className="flex items-center gap-3 py-3 text-muted-foreground">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-input">
                <UserPlusIcon className="size-4" aria-hidden="true" />
              </span>
              Open place
            </li>
          ))}
      </ul>
      {!team.lockedAt && closed && <p>The admin has to approve this team now.</p>}
      {open &&
        (!isLeader || team.members.length < 4 || team.invites.length > 0) &&
        (isLeader ? (
          <div className="flex flex-col gap-4 border-t pt-4">
            {team.invites.map((invite) => (
              <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-words">Invited: {invite.email}</p>
                <ApiForm url={`/api/teams/invites/${invite.id}`} label="Cancel invite" variant="ghost" compact done="Invite cancelled">
                  <input type="hidden" name="action" value="cancel" />
                </ApiForm>
              </div>
            ))}
            {team.members.length < 4 && <InviteSearch invited={team.invites.map((i) => i.email)} />}
          </div>
        ) : (
          <div className="flex flex-col gap-2 border-t pt-4">
            <p>Waiting for the leader to lock the team.</p>
            <ApiForm url="/api/teams/leave" label="Leave team" variant="outline" done="You left the team" confirm="Leave this team?" />
          </div>
        ))}
    </Panel>
  );
}

function LockTeam({ team, domainsNeeded }: { team: Team; domainsNeeded: number }) {
  return (
    <Panel title="Lock your team">
      <p className="text-muted-foreground">Locking is permanent: nobody can join or leave afterwards. A team under 3 members needs admin approval.</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        {team.domains.length >= domainsNeeded ? (
          <ApiForm url="/api/teams/lock" label="Lock team" done="Team locked" confirm="Lock the team? This cannot be undone." />
        ) : (
          <p className="rounded-lg bg-muted p-3 font-medium">
            To lock your team, first choose at least {domainsNeeded} {domainsNeeded === 1 ? "domain" : "domains"} under Domains and save.
          </p>
        )}
        <ApiForm
          url="/api/teams/delete"
          label="Delete team"
          variant="ghost"
          compact
          done="Team deleted"
          confirm="Delete this team?"
          className="sm:ml-auto [&>button]:text-muted-foreground"
        />
      </div>
    </Panel>
  );
}

type MentorProps = {
  team: Team;
  viewer: Viewer;
  cycle: Awaited<ReturnType<typeof getCycle>>;
  mentors: Awaited<ReturnType<typeof listMentors>>;
};

function Mentor({ team, viewer, cycle, mentors }: MentorProps) {
  const names = new Map(mentors.map((m) => [m.id, m.name]));
  const accepted = team.requests.find((r) => r.status === "accepted");
  const pending = team.requests.find((r) => r.status === "pending" && cycle.allocationStartedAt);
  const declined = team.requests.filter((r) => r.status === "rejected" || r.status === "expired");
  const isLeader = team.leaderId === viewer.user.id;
  const late = rankingClosed(cycle);
  const picking = !late && !cycle.allocationStartedAt && !accepted && !needsApproval(team) && isLeader && mentors.length >= cycle.mentorsToRank;

  return (
    <Panel title="Mentor">
      {accepted ? (
        <>
          <p className="text-lg font-semibold break-words">Mentor: {accepted.mentor.name}</p>
          <Link href="/student/reviews" className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-fit")}>
            <ClipboardCheckIcon aria-hidden="true" />
            Reviews
            <LinkPending />
          </Link>
        </>
      ) : pending ? (
        <>
          <p className="font-medium break-words">
            Waiting for {pending.mentor.name} (choice {pending.rank}).
          </p>
          <p className="text-muted-foreground">
            Round {pending.round} ends {showTime(cycle.rounds[pending.round - 1].deadline)}.
          </p>
        </>
      ) : needsApproval(team) ? (
        <p>Your team has fewer than 3 members and needs admin approval.</p>
      ) : cycle.allocationStartedAt ? (
        <p>No mentor yet. The admin will match your team.</p>
      ) : null}

      {/* The leader sees the ranking on the cards while picking. */}
      {!accepted && !picking && team.preferences.length > 0 && (
        <div>
          <h3 className="font-medium">Your ranking</h3>
          <ol className="list-decimal pl-5">
            {team.preferences.map((p) => (
              <li key={p.rank} className="py-0.5">
                {names.get(p.mentorId) ?? "Mentor no longer listed"}
              </li>
            ))}
          </ol>
        </div>
      )}
      {declined.length > 0 && (
        <ul className="text-muted-foreground">
          {declined.map((r) => (
            <li key={r.id}>
              {r.mentor.name}: {r.status === "expired" ? "did not answer in time" : "declined"}
            </li>
          ))}
        </ul>
      )}

      {!cycle.allocationStartedAt && !accepted && !needsApproval(team) &&
        (late ? (
          <p>The mentor ranking deadline has passed{team.preferences.length ? "." : " and your team did not rank. The admin can extend it or match your team."}</p>
        ) : !isLeader ? (
          <p>{team.preferences.length ? "Your leader has ranked mentors." : "Waiting for the leader to rank mentors."}</p>
        ) : mentors.length < cycle.mentorsToRank ? (
          <p className="text-muted-foreground">The admin has not published the mentors yet. Ranking opens once they do.</p>
        ) : (
          // Remount after saving, so the cards show what is stored.
          <MentorPicker
            key={team.preferences.map((p) => p.mentorId).join()}
            mentors={mentors.map((m) => ({ id: m.id, name: m.name, domains: m.domains, full: m.taken >= cycle.mentorCapacity }))}
            count={cycle.mentorsToRank}
            until={cycle.rankingDeadline ? showTime(cycle.rankingDeadline) : undefined}
            saved={team.preferences.map((p) => p.mentorId)}
          />
        ))}
    </Panel>
  );
}
