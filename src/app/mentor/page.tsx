import { InboxIcon } from "lucide-react";
import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import { MessageSquareIcon } from "@/components/icons/message-square";
import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import { Empty, Panel, Status } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { buttonVariants } from "@/components/ui/button";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { advanceExpired, getCycle, listClosedRequests, listRequests } from "@/modules/allocation";
import { pageViewer } from "@/modules/auth/page-viewer";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";

export default async function MentorPage() {
  const viewer = await pageViewer("mentor");
  await advanceExpired(viewer.scope);
  const [cycle, all, closed] = await Promise.all([getCycle(viewer), listRequests(viewer), listClosedRequests(viewer)]);
  const requests = all.filter((r) => r.status === "accepted" || cycle.allocationStartedAt);
  const taken = requests.filter((r) => r.status === "accepted").length;
  const declined = closed.filter((r) => r.status !== "cancelled");
  const stats = [
    ["Active teams", taken],
    ["Awaiting your reply", requests.length - taken],
    ["Declined or missed", declined.length],
    ["Total requests", requests.length + closed.length],
  ] as const;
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
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <dd className="text-2xl font-semibold">{value}</dd>
            <dt className="text-sm text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>
      {!cycle.allocationStartedAt && (
        <Empty icon={CalendarDaysIcon} title="Allocation has not started.">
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
            title={<span className="font-mono tracking-wider">{request.team.groupId ? `${request.team.groupId} (${request.team.code})` : request.team.code}</span>}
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
            {request.status === "accepted" && (
              <>
                <p className="break-words">{request.team.topics[0]?.title ?? <span className="text-muted-foreground">No approved topic yet</span>}</p>
                <Progress reviews={request.team.reviews} />
              </>
            )}
            {request.status === "accepted" ? (
              <Link href={`/mentor/teams/${request.teamId}`} className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
                <MessageSquareIcon aria-hidden="true" />
                Topics, reviews and chat
              </Link>
            ) : (
              <>
                <p className="rounded-lg bg-muted p-3">
                  You are choice {request.rank}. Answer by {showTime(cycle.rounds[request.round - 1].deadline)}, or the team moves on.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <ApiForm url={`/api/mentor/requests/${request.id}/accept`} label="Accept" done="Team accepted" confirm="Accept this team? You can remove it later from its page." />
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
      {closed.length > 0 && (
        <details className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <summary className="cursor-pointer font-medium">Declined and unavailable requests ({closed.length})</summary>
          <ul className="flex flex-col divide-y pt-2">
            {closed.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="font-mono">{r.team.groupId ?? r.team.code}</span>
                <span className="text-muted-foreground">{CLOSED[r.status as keyof typeof CLOSED]}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Shell>
  );
}

const CLOSED = { rejected: "Declined, or you had no free slot", expired: "Not answered in time", cancelled: "No longer available" };

// How far each review has got.
function Progress({ reviews }: { reviews: { number: number; status: string }[] }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {REVIEWS.map((n) => {
        const status = reviews.find((r) => r.number === n)?.status;
        const [text, width] = status === "completed" ? ["Done", "w-full"] : status === "submitted" ? ["To review", "w-2/3"] : status ? ["Writing", "w-1/3"] : ["Not started", "w-0"];
        return (
          <div key={n} className="min-w-0 text-xs">
            <p className="font-medium">{reviewName(n)}</p>
            <p className="text-muted-foreground">{text}</p>
            <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-input/60">
              <div className={cn("h-full bg-primary", width)} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
