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
import { CHECK_ROW, Empty, Initials, LINK, Panel, Status, SURFACE, type Tone } from "@/components/blocks";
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
import { hiddenSince } from "@/modules/allocation/engine";
import { findTeam, formationClosed, listInvites, needsApproval } from "@/modules/teams";
import { getDivisions, listDomains } from "@/modules/workflow/cycle";
import { classOf } from "@/modules/workflow/divisions";
import { InviteSearch } from "./invite-search";
import { MentorPicker } from "./mentor-picker";
import { TopicTurn } from "@/components/topics/turn";
import { MeetLink } from "@/components/meet-link";
import { ChatColumns } from "@/components/topics/chat-columns";
import { topicSummary } from "@/modules/topics";
import { reviewPage } from "@/modules/reviews";
import { ReviewTurn } from "@/components/reviews/review-turn";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";

export default async function StudentPage() {
  const viewer = await pageViewer("student");
  const [, domains, invites] = await Promise.all([advanceExpired(viewer.scope), listDomains(viewer), listInvites(viewer)]);
  // After the deadlines are applied, so these show where the team is now.
  const [team, cycle, mentors] = await Promise.all([findTeam(viewer), getCycle(viewer), listMentors(viewer)]);
  const closed = formationClosed(cycle);
  const accepted = team?.requests.some((r) => r.status === "accepted");
  const topic = team && accepted ? await topicSummary(viewer, team.id) : null;
  const approved = !!topic?.topics.some((t) => t.status === "approved");
  const reviews = team && accepted ? await reviewPage(viewer, team.id) : null;
  // Reviews take over from the topic once it is approved and the signed form is in.
  const reviewing = approved && !!topic?.signed;
  // With a mentor the chat takes the right side, so these stack in one column.
  const teamPanels = team && (
    <>
      {/* Team spans both columns when there is nothing to put beside it. */}
      <div className={cn("grid items-start gap-4", !accepted && "lg:grid-cols-2 lg:[&>*:has(+:empty)]:col-span-2")}>
        <Team team={team} viewer={viewer} closed={closed} />
        <div className="flex flex-col gap-4 empty:hidden">
          <Domains team={team} viewer={viewer} domains={domains} min={cycle.minDomains} />
          {/* After domains, which locking needs. With none set up, it must not wait for them. */}
          {!team.lockedAt && !closed && team.leaderId === viewer.user.id && (
            <LockTeam team={team} domainsNeeded={domains.some((d) => d.active) ? Math.max(1, cycle.minDomains) : 0} />
          )}
        </div>
      </div>
      {team.lockedAt && <Mentor team={team} viewer={viewer} cycle={cycle} mentors={mentors} />}
    </>
  );
  return (
    <Shell viewer={viewer} title="Your project">
      {/* While the team is forming, others change it. Poll only when an answer or an invite is expected. */}
      {!team?.lockedAt && !closed && (
        <AutoRefresh poll={!team || (team.leaderId === viewer.user.id && team.invites.length > 0 && team.members.length < 4)} />
      )}
      {/* More than one batch means they were promoted, so these may have changed. */}
      {viewer.batches.length > 1 && !viewer.readOnly && <Details viewer={viewer} />}
      {reviewing && reviews && (
        <ReviewTurn data={reviews} userId={viewer.user.id} canAct={!viewer.readOnly && cycle.active}>
          {!team?.githubUrl && (
            <p className="font-medium">
              Still to do: <Link href="/student/topics" className={LINK}>add the GitHub link</Link>.
            </p>
          )}
        </ReviewTurn>
      )}
      {topic && !reviewing && (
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
        done={[!!team, !!team?.lockedAt, !!accepted || !!team?.preferences.length, !!accepted, approved, ...REVIEWS.map((n) => reviews?.reviews[n - 1].data?.status === "completed")]}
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
      {team && (accepted ? <ChatColumns teamId={team.id} meet={<MeetLink url={team.meetLink} teamId={team.id} canSet={!viewer.readOnly && cycle.active && team.leaderId === viewer.user.id} />}>{teamPanels}</ChatColumns> : teamPanels)}
      {team ? null : closed || viewer.readOnly ? (
        <Empty icon={UsersRoundIcon} title="You are not in a team">
          {viewer.readOnly ? "You had no team in this batch." : "The admin will place you in a team."}
        </Empty>
      ) : (
        <>
          <Invites invites={invites} />
          <NoTeam name={viewer.user.name} />
        </>
      )}
    </Shell>
  );
}

async function Details({ viewer }: { viewer: Viewer }) {
  const { branch, division, rollNumber } = viewer.user;
  return (
    <details>
      <summary className="cursor-pointer py-2 font-medium">
        Your division and roll number: {classOf(viewer.user)} {rollNumber}
      </summary>
      <ApiForm key={`${branch} ${division} ${rollNumber}`} url="/api/student/details" label="Save details" done="Details saved" className="max-w-sm">
        <DetailsFields id="own" table={await getDivisions(viewer)} branch={branch} division={division} rollNumber={rollNumber} />
      </ApiForm>
    </details>
  );
}

// A team is four places. Show them, one already taken.
function NoTeam({ name }: { name: string }) {
  return (
    <div className={cn(SURFACE, "grid overflow-hidden lg:grid-cols-[3fr_2fr]")}>
      <section className="flex flex-col gap-6 p-5 sm:p-8">
        <div>
          <h2 className="text-2xl font-medium tracking-tight">Start a team</h2>
          <p className="mt-1 text-muted-foreground">You lead it, and invite up to 3 others with a code or link.</p>
        </div>
        <ul aria-label="Team places" className="grid max-w-md grid-cols-4 gap-2 text-center text-sm">
          <li className="flex flex-col items-center gap-2 font-medium">
            <Initials name={name} className="size-14 text-base" />
            You
          </li>
          {[1, 2, 3].map((place) => (
            <li key={place} className="flex flex-col items-center gap-2 text-muted-foreground">
              <span className="flex size-14 items-center justify-center rounded-full border-2 border-dashed border-input">
                <UserPlusIcon className="size-5" aria-hidden="true" />
              </span>
              Open
            </li>
          ))}
        </ul>
        <ApiForm url="/api/teams" label="Create team" done="Team created" />
      </section>
      <section className="flex flex-col justify-center gap-4 border-t bg-brand-soft p-5 sm:p-8 lg:border-t-0 lg:border-l">
        <div>
          <h2 className="text-2xl font-medium tracking-tight">Join a team</h2>
          <p className="mt-1 text-muted-foreground">Ask the leader for their code.</p>
        </div>
        <ApiForm url="/api/teams/join" label="Join team" done="You joined the team">
          <Label htmlFor="code">Team code</Label>
          <Input
            id="code"
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="6 letters and numbers"
            required
            maxLength={20}
            className="h-14 bg-white font-mono text-2xl tracking-[0.3em] uppercase placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:normal-case"
          />
        </ApiForm>
      </section>
    </div>
  );
}

// The year's steps, in order. Each goes to where that step is done.
function Progress({ done, deadlines }: { done: boolean[]; deadlines: string[] }) {
  const steps = [
    ["Team", "#team"],
    ["Lock", "#team"],
    ["Ranking", "#mentor"],
    ["Mentor", "#mentor"],
    ["Topic", "/student/topics"],
    ...REVIEWS.map((n) => [reviewName(n), `/student/reviews#review-${n}`]),
  ];
  const current = done.indexOf(false);
  return (
    <div className="flex flex-col gap-3 py-1">
      <ol aria-label="Progress" className="grid w-full grid-cols-4 gap-y-3 sm:grid-cols-8">
        {steps.map(([step, href], i) => (
          <li key={step} aria-current={i === current ? "step" : undefined} className="relative">
            {i > 0 && <span aria-hidden="true" className={cn("absolute top-4 right-1/2 h-0.5 w-full", i === 4 && "max-sm:hidden", done[i - 1] || i === current ? "bg-brand" : "bg-input")} />}
            <Link href={href} className="group flex flex-col items-center gap-1.5 text-center">
              <span
                className={cn(
                  "relative z-10 flex size-[34px] items-center justify-center rounded-full text-sm font-semibold shadow-lift",
                  done[i] ? "bg-brand text-white" : "bg-white",
                  i === current && "outline-2 outline-brand",
                )}
              >
                {done[i] ? <CheckIcon className="size-4" aria-hidden="true" /> : i + 1}
              </span>
              <span className={cn("text-[13px] group-hover:underline sm:text-sm", i === current ? "font-medium" : "text-muted-foreground")}>{step}</span>
              {done[i] && <span className="sr-only">done</span>}
            </Link>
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
      id="team"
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
          <li key={user.id} className="flex flex-wrap items-center gap-3 py-3">
            <Initials name={user.name} />
            <div className="min-w-40 flex-1 break-words">
              <p className="font-medium">
                {user.name} {user.id === team.leaderId && <Status tone="accent">Leader</Status>}
              </p>
              <p className="text-muted-foreground">
                {user.email} {user.rollNumber}
              </p>
            </div>
            {isLeader && open && user.id !== viewer.user.id && (
              <div className="ml-auto flex gap-2">
                <ApiForm url="/api/teams/leader" label="Make leader" variant="outline" compact done="Leader changed" confirm={`Make ${user.name} the leader?`}>
                  <input type="hidden" name="userId" value={user.id} />
                </ApiForm>
                <ApiForm url="/api/teams/remove" label="Remove" variant="danger" compact icon done="Member removed" confirm={`Remove ${user.name}?`}>
                  <input type="hidden" name="userId" value={user.id} />
                </ApiForm>
              </div>
            )}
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
            {team.invites.length > 0 && (
              <section>
                <h3 className="font-medium">Invited</h3>
                <ul className="divide-y">
                  {team.invites.map((invite) => (
                    <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                      <p className="min-w-0 break-words">{invite.email}</p>
                      <ApiForm url={`/api/teams/invites/${invite.id}`} label="Cancel invite" variant="danger" compact done="Invite cancelled">
                        <input type="hidden" name="action" value="cancel" />
                      </ApiForm>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {team.members.length < 4 && <InviteSearch invited={team.invites.map((i) => i.email)} />}
          </div>
        ) : (
          <div className="flex flex-col gap-2 border-t pt-4">
            <p>Waiting for the leader to lock the team.</p>
            {/* Deliberately slow: opened, the code typed, then confirmed. The leader has no such option. */}
            <details>
              <summary className="w-fit cursor-pointer py-2 text-sm font-medium text-destructive">Leave this team</summary>
              <ApiForm url="/api/teams/leave" label="Leave team" variant="danger" done="You left the team" confirm="Leave this team? To return you need its code and a free place.">
                <Label htmlFor="leave-code">Type {team.code} to leave</Label>
                {/* No name, so it is checked here and not sent. */}
                <Input id="leave-code" placeholder="Type the team code" autoComplete="off" autoCapitalize="characters" required pattern={`${team.code}|${team.code.toLowerCase()}`} className="max-w-xs font-mono" />
              </ApiForm>
            </details>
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
          variant="danger"
          compact
          done="Team deleted"
          confirm="Delete this team?"
          className="sm:ml-auto"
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

const ANSWERS: Record<string, [string, Tone]> = {
  pending: ["Waiting for an answer", "accent"],
  rejected: ["Declined", "bad"],
  expired: ["Did not answer in time", "wait"],
};

function Mentor({ team, viewer, cycle, mentors }: MentorProps) {
  const names = new Map(mentors.map((m) => [m.id, m.name]));
  const accepted = team.requests.find((r) => r.status === "accepted");
  // Answers from ranked mentors show on their row; only the others need their own line.
  const unranked = team.requests.filter((r) => (r.status === "rejected" || r.status === "expired") && !team.preferences.some((p) => p.mentorId === r.mentorId));
  const isLeader = team.leaderId === viewer.user.id;
  const late = rankingClosed(cycle);
  const picking = !late && !cycle.allocationStartedAt && !accepted && !needsApproval(team) && isLeader && mentors.length >= cycle.mentorsToRank;
  const awaiting = !!cycle.allocationStartedAt && !!hiddenSince(cycle);
  // Only reachable once results are out: a team taken off its mentor is asking the next one.
  const pending = team.requests.find((r) => r.status === "pending" && cycle.allocationStartedAt);

  return (
    <Panel id="mentor" title="Mentor">
      {accepted ? (
        <>
          <p className="text-lg font-semibold break-words">Mentor: {accepted.mentor.name}</p>
          <Link href="/student/reviews" className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-fit")}>
            <ClipboardCheckIcon aria-hidden="true" />
            Reviews
            <LinkPending />
          </Link>
        </>
      ) : needsApproval(team) ? (
        <p>Your team has fewer than 3 members and needs admin approval.</p>
      ) : awaiting ? (
        <>
          <p className="font-medium">Mentors are answering.</p>
          <p className="text-muted-foreground">Your result appears here when mentor allocation ends. You do not need to do anything.</p>
        </>
      ) : pending ? (
        <>
          <p className="font-medium break-words">
            Waiting for {pending.mentor.name} to approve your team (choice {pending.rank}).
          </p>
          <p className="text-muted-foreground">
            Round {pending.round} ends {showTime(cycle.rounds[pending.round - 1].deadline)}.
          </p>
          <p className="text-muted-foreground">You do not need to do anything. If they decline or do not answer, your team moves on automatically.</p>
        </>
      ) : cycle.allocationStartedAt ? (
        <p>No mentor yet. The admin will match your team.</p>
      ) : null}

      {!cycle.allocationStartedAt && !accepted && !needsApproval(team) &&
        (late ? (
          <p>
            {team.preferences.length
              ? "Your ranking is locked. Next, Wait for mentors to approve your team. You do not need to do anything for now."
              : "The mentor ranking deadline has passed and your team did not rank. The admin can extend it or match your team."}
          </p>
        ) : !isLeader ? (
          <p>{team.preferences.length ? "Your leader has ranked mentors. Next, mentors are asked to approve your team." : "Waiting for the leader to rank mentors."}</p>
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

      {/* The leader sees the ranking on the cards while picking. */}
      {!accepted && !picking && team.preferences.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Your ranking</h3>
          {/* Columns, not a grid, so the order reads down and then across. */}
          <ol className="gap-3 sm:columns-2 lg:columns-3">
            {team.preferences.map((p) => {
              const mentor = mentors.find((m) => m.id === p.mentorId);
              const request = team.requests.find((r) => r.mentorId === p.mentorId);
              const status = request && ANSWERS[request.status === "pending" && !cycle.allocationStartedAt ? "" : request.status];
              return (
                <li key={p.rank} className="mb-3 flex break-inside-avoid items-start gap-3 rounded-[10px] border border-white bg-white p-3.5 shadow-soft">
                  <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand-ink">{p.rank}</span>
                  <span className="flex min-h-[30px] min-w-0 flex-1 flex-col justify-center gap-1.5">
                    <span className="font-medium break-words">{mentor?.name ?? "Mentor no longer listed"}</span>
                    {(status || !!mentor?.domains.length) && (
                      <span className="flex flex-wrap gap-1">
                        {status && <Status tone={status[1]}>{status[0]}</Status>}
                        {mentor?.domains.map((d) => (
                          <Status key={d}>{d}</Status>
                        ))}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {unranked.length > 0 && (
        <ul className="text-muted-foreground">
          {unranked.map((r) => (
            <li key={r.id}>
              {r.mentor.name}: {r.status === "expired" ? "did not answer in time" : "declined"}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
