import { CalendarClockIcon, InboxIcon, MessagesSquareIcon } from "lucide-react";
import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import { Empty, Panel, Status } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { buttonVariants } from "@/components/ui/button";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { advanceExpired, getCycle, listPastTeams, listRequests } from "@/modules/allocation";
import { pageViewer } from "@/modules/auth/page-viewer";

export default async function MentorPage() {
  const viewer = await pageViewer("mentor");
  const [, past] = await Promise.all([advanceExpired(viewer.scope), listPastTeams(viewer)]);
  const [cycle, all] = await Promise.all([getCycle(viewer), listRequests(viewer)]);
  const requests = all.filter((r) => r.status === "accepted" || cycle.allocationStartedAt);
  const taken = requests.filter((r) => r.status === "accepted").length;
  // Requests waiting for an answer come first.
  const sorted = [...requests].sort((a, b) => Number(a.status === "accepted") - Number(b.status === "accepted"));
  return (
    <Shell viewer={viewer} title="My teams">
      <div className="flex flex-col gap-2">
        <p className="font-medium">
          Teams accepted: {taken} of {cycle.mentorCapacity}
        </p>
        <div aria-hidden="true" className="h-2 max-w-sm overflow-hidden rounded-full bg-input/60">
          <div className="h-full bg-primary" style={{ width: `${Math.min(100, (taken / cycle.mentorCapacity) * 100)}%` }} />
        </div>
      </div>
      {!cycle.allocationStartedAt && (
        <Empty icon={CalendarClockIcon} title="Allocation has not started.">
          Team requests appear here once the admin starts it. You will get a notification.
        </Empty>
      )}
      {cycle.allocationStartedAt && requests.length === 0 && (
        <Empty icon={InboxIcon} title="No team is waiting for you.">
          New requests appear here and in your notifications.
        </Empty>
      )}
      <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-2">
        {sorted.map((request) => (
          <Panel
            key={request.id}
            title={<span className="font-mono tracking-wider">{request.team.code}</span>}
            aside={request.status === "accepted" ? <Status tone="done">Accepted</Status> : <Status tone="wait">Needs your answer</Status>}
          >
            <ul className="flex flex-col divide-y">
              {request.team.members.map(({ user }) => (
                <li key={user.id} className="flex flex-wrap justify-between gap-x-3 py-2 break-words">
                  <span className="font-medium">{user.name}</span>
                  <span className="text-muted-foreground">
                    {user.division} {user.rollNumber}
                  </span>
                </li>
              ))}
            </ul>
            {request.status === "accepted" ? (
              <Link href={`/mentor/teams/${request.teamId}`} className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
                <MessagesSquareIcon aria-hidden="true" />
                Topics, reviews and chat
              </Link>
            ) : (
              <>
                <p className="rounded-lg bg-muted p-3">
                  You are choice {request.rank}. Answer by {showTime(cycle.rounds[request.round - 1].deadline)}, or the team moves on.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <ApiForm url={`/api/mentor/requests/${request.id}/accept`} label="Accept" done="Team accepted" confirm="Accept this team? This cannot be undone." />
                  <ApiForm
                    url={`/api/mentor/requests/${request.id}/reject`}
                    label="Reject"
                    variant="outline"
                    done="Request rejected"
                    confirm="Reject this team? This cannot be undone."
                  />
                </div>
              </>
            )}
          </Panel>
        ))}
      </div>
      {past.length > 0 && (
        <details>
          <summary className="cursor-pointer py-2 font-medium">Teams from earlier cycles</summary>
          <ul>
            {past.map(({ teamId, team }) => (
              <li key={teamId}>
                <Link href={`/mentor/teams/${teamId}`} className="block py-2 underline underline-offset-4">
                  {team.groupId ?? team.code}, {team.cycle.name}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Shell>
  );
}
