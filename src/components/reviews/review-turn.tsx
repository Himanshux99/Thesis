import { ClipboardCheckIcon } from "lucide-react";
import Link from "next/link";
import { Status, SURFACE, type Tone } from "@/components/blocks";
import { LinkPending } from "@/components/link-pending";
import { buttonVariants } from "@/components/ui/button";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { reviewPage } from "@/modules/reviews";
import { reviewName } from "@/modules/workflow/forms";

type Data = Awaited<ReturnType<typeof reviewPage>>;

// Whose move it is on the current review, for the student home.
function turn(review: Data["reviews"][number], userId: string, isLeader: boolean, canAct: boolean): [Tone, string, string, string] {
  const name = reviewName(review.number);
  const { data: row, form, blocker } = review;
  if (!canAct) return ["neutral", "Closed", `${name} was not completed`, ""];
  if (row?.status === "submitted") return ["wait", "With your mentor", `${name} is submitted`, ""];
  if (!row && (form.state === "closed" || blocker)) return ["neutral", "Not open yet", `${name} is not open`, "You will get a notification when the admin opens it."];
  if (form.state !== "open") return ["bad", "Deadline passed", `${name} can no longer be changed`, "Your leader can ask for an extension."];
  const back = row?.status === "rejected" ? `Sent back: ${row.reason}` : "";
  if (!row?.contributions.some((c) => c.userId === userId)) return ["accent", "Your turn", `Add your contribution to ${name}`, back];
  if (isLeader) return ["accent", "Your turn", `Submit ${name}`, back || "Every member needs an entry before you can submit."];
  return ["wait", "With your leader", "Your contribution is saved", back || `Your leader submits ${name}.`];
}

export function ReviewTurn({ data, userId, canAct, children }: { data: Data; userId: string; canAct: boolean; children?: React.ReactNode }) {
  const review = data.reviews.find((r) => r.data?.status !== "completed");
  const [tone, who, title, detail] = review
    ? turn(review, userId, data.team.leaderId === userId, canAct)
    : (["done", "Completed", "All reviews are completed", ""] as const);
  const deadline = review?.form.state === "open" && review.form.deadline && review.data?.status !== "submitted" ? `Open until ${showTime(review.form.deadline)}.` : "";
  return (
    // Text on the left and the button on the right, so the card stays short.
    <section aria-label="Review status" className={cn(SURFACE, "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between", tone === "accent" && "ring-2 ring-brand")}>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Status tone={tone}>{who}</Status>
          <h2 className="text-lg font-medium tracking-tight break-words">{title}</h2>
        </div>
        {(detail || deadline) && (
          <p className="break-words text-sm text-muted-foreground">
            {detail} {deadline && <span className="font-medium text-foreground">{deadline}</span>}
          </p>
        )}
        {children}
      </div>
      <Link href={review ? `/student/reviews#review-${review.number}` : "/student/reviews"} className={cn(buttonVariants(), "w-full shrink-0 sm:w-auto")}>
        <ClipboardCheckIcon aria-hidden="true" />
        {review ? `Go to ${reviewName(review.number)}` : "See marks"}
        <LinkPending />
      </Link>
    </section>
  );
}
