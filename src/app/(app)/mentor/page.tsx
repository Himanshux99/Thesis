import { classOf } from "@/modules/workflow/divisions";
import { InboxIcon } from "lucide-react";
import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import { MessageSquareIcon } from "@/components/icons/message-square";
import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import { Empty, Panel, Stats, Status, SURFACE } from "@/components/blocks";
import { LinkPending } from "@/components/link-pending";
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
    ["Teams accepted", `${taken} of ${cycle.mentorCapacity}`],
    ["Awaiting your reply", requests.length - taken],
    ["Declined or missed", declined.length],
    ["Total requests", requests.length + closed.length],
  ] as const;
  // Requests waiting for an answer come first.
  const sections = [
    ["Pending requests", requests.filter((r) => r.status !== "accepted")],
    ["Accepted teams", requests.filter((r) => r.status === "accepted")],
  ] as const;
  return (
    <Shell viewer={viewer} title="My teams">
      <Stats items={stats} />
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
      {sections.map(
        ([heading, list]) =>
          list.length > 0 && (
            <section key={heading} className="flex flex-col gap-3">
              <h2 className="text-lg font-medium tracking-tight">
                {heading} ({list.length})
              </h2>
              {list.map((request) => (
                <Panel
                  key={request.id}
                  className={request.status === "accepted" ? undefined : "ring-2 ring-warning/50"}
                  title={<span className="font-mono tracking-wider">{request.team.groupId ? `${request.team.groupId} (${request.team.code})` : request.team.code}</span>}
                  aside={request.status === "accepted" ? <Status tone="done">Accepted</Status> : <Status tone="wait">Needs your answer</Status>}
                >
                  <ul className="grid gap-x-8 sm:grid-cols-2">
                    {request.team.members.map(({ user }) => (
                      <li key={user.id} className="flex min-w-0 flex-wrap justify-between gap-x-3 border-b py-2 break-words">
                        <span className="font-medium">{user.name}</span>
                        <span className="text-muted-foreground">
                          {classOf(user)} {user.rollNumber}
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
                    <Link href={`/mentor/teams/${request.teamId}`} className={cn(buttonVariants({ variant: "outline" }), "w-full sm:w-auto sm:self-start")}>
                      <MessageSquareIcon aria-hidden="true" />
                      Topics, reviews and chat
                      <LinkPending />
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
            </section>
          ),
      )}
      {closed.length > 0 && (
        <details className={cn(SURFACE, "p-4")}>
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
            <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/10">
              <div className={cn("h-full bg-brand", width)} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
