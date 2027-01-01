import { Status, SURFACE, type Tone } from "@/components/blocks";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { formState } from "@/modules/workflow";

type Props = {
  topics: { title: string; status: "pending" | "changes_requested" | "rejected" | "approved" }[];
  form: Awaited<ReturnType<typeof formState>>;
  mentor?: boolean;
  canAct: boolean; // false in a batch that is closed to the viewer
  children?: React.ReactNode;
};

// Topic approval goes back and forth, so say first whose move it is and by when.
export function turn({ topics, form, mentor, canAct }: Omit<Props, "children">): [Tone, string, string, string] {
  const approved = topics.find((t) => t.status === "approved");
  if (approved) return ["done", "Approved", `Final topic: ${approved.title}`, ""];
  const revise = topics.find((t) => t.status === "changes_requested");
  const waiting = topics.filter((t) => t.status === "pending").length;
  const count = `${waiting} ${waiting === 1 ? "topic" : "topics"}`;
  if (!canAct) return ["neutral", "Closed", "No topic was approved", ""];
  if (mentor) {
    if (waiting) {
      const next = `${waiting} of ${topics.length} ${waiting === 1 ? "is" : "are"} waiting for your answer. Use Review and take action on a topic to approve, reject or ask for changes.`;
      return ["accent", "Your turn", "Choose one topic to approve", next];
    }
    if (revise) return ["wait", "With the team", "Waiting for their changes", ""];
    return ["neutral", "With the team", "Waiting for a topic", ""];
  }
  const open = form.state === "open";
  if (open && revise) return ["accent", "Your turn", `Revise “${revise.title}”`, "Tap Respond to changes on the topic to edit it. Saving sends it back."];
  if (waiting) return ["wait", "With your mentor", `${count} waiting for an answer`, open ? "You can still edit or add topics." : ""];
  if (open) return ["accent", "Your turn", topics.length ? "Add a new topic" : "Add your first topic", "Three or more ideas are recommended."];
  if (form.state === "locked") return ["bad", "Deadline passed", "Topics can no longer be changed", ""];
  return ["neutral", "Not open yet", "Topic submission is not open", "The admin opens it."];
}

export function TopicTurn(props: Props) {
  const [tone, who, title, detail] = turn(props);
  const { form, topics } = props;
  const approved = topics.some((t) => t.status === "approved");
  return (
    <section aria-label="Topic approval status" className={cn(SURFACE, "flex flex-col gap-2 p-4 sm:p-5", tone === "accent" && "ring-2 ring-brand")}>
      <Status tone={tone}>{who}</Status>
      <h2 className="text-lg font-medium tracking-tight break-words">{title}</h2>
      {detail && <p className="text-muted-foreground">{detail}</p>}
      {!approved && form.deadline && (
        <p className="font-medium">
          {form.state === "locked" ? "The topic form closed on" : "Topic form open until"} {showTime(form.deadline)}.
        </p>
      )}
      {props.children}
    </section>
  );
}
