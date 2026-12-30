import { MessageSquareTextIcon, PencilIcon, Undo2Icon } from "lucide-react";
import Link from "next/link";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { ApiForm } from "@/components/api-form";
import { LINK, Panel, Status, type Tone } from "@/components/blocks";
import { ExternalLink } from "@/components/markdown";
import { MeetLink } from "@/components/meet-link";
import { TeamTabs } from "@/components/team-tabs";
import { Upload } from "@/components/topics/upload";
import { Donut } from "./donut";
import { EntryEditor, MemberHeader } from "./entry-editor";
import { MemberPicker } from "./member-picker";
import { PercentSlider } from "./percent-slider";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Viewer } from "@/modules/auth/guard";
import type { reviewPage } from "@/modules/reviews";
import { CHOICES } from "@/modules/reviews/marking";
import { reviewName } from "@/modules/workflow/forms";

type Data = Awaited<ReturnType<typeof reviewPage>>;
type Review = Data["reviews"][number];
type Props = { data: Data; viewer: Viewer; review: Review };

const statusText = {
  in_progress: "In progress",
  submitted: "Submitted, waiting for the mentor",
  rejected: "Sent back by the mentor",
  completed: "Completed",
};

const statusTone: Record<keyof typeof statusText, Tone> = { in_progress: "neutral", submitted: "wait", rejected: "bad", completed: "done" };

export function ReviewsView({ data, viewer }: { data: Data; viewer: Viewer }) {
  return (
    <>
      <RepoCard data={data} viewer={viewer} />
      {/* Opens on the review the team is on. */}
      <TeamTabs
        key={data.team.id}
        initial={reviewName((data.reviews.find((r) => r.data?.status !== "completed") ?? data.reviews[data.reviews.length - 1]).number)}
        tabs={data.reviews.map((review) => ({
          label: reviewName(review.number),
          anchor: `review-${review.number}`,
          done: review.data?.status === "completed",
          content: <ReviewPanel data={data} viewer={viewer} review={review} />,
        }))}
      />
    </>
  );
}

export function RepoCard({ data, viewer }: { data: Data; viewer: Viewer }) {
  const { githubUrl } = data.team;
  return (
    <Panel title="GitHub repository">
      {githubUrl ? (
        <p>
          <ExternalLink href={githubUrl}>{githubUrl}</ExternalLink>
        </p>
      ) : (
        <p className="text-muted-foreground">Not added yet. {viewer.user.role === "student" && "Add it on the Topics page after your topic is approved."}</p>
      )}
      <p className="text-sm text-muted-foreground">
        The same link is used for every review.{githubUrl && viewer.user.role === "student" && !viewer.readOnly && data.team.cycle.active && (
          <>
            {" "}
            You can change it on the <Link href="/student/topics" className={LINK}>Topics page</Link>.
          </>
        )}
      </p>
    </Panel>
  );
}

// No row, and nothing can be written yet: there is no status or deadline to show.
const notYet = ({ data, form, blocker }: Props["review"]) => !data && (form.state === "closed" || !!blocker);

export function ReviewPanel({ data, viewer, review }: Props) {
  const status = review.data?.status;
  const { deadline, state } = review.form;
  const frozen = status === "submitted" || status === "completed";
  return (
    <Panel
      id={`review-${review.number}`}
      data-testid={`review-${review.number}`}
      title={
        <span className="flex flex-wrap items-center gap-2.5">
          {reviewName(review.number)}
          {!notYet(review) && <Status tone={status ? statusTone[status] : "neutral"}>{status ? statusText[status] : "Not started"}</Status>}
        </span>
      }
      aside={
        !notYet(review) &&
        !frozen &&
        deadline && (
          <p className="ml-auto text-sm text-muted-foreground">
            {state === "locked" ? "The form closed on" : "Open until"} {showTime(deadline)}
          </p>
        )
      }
    >
      <Body data={data} viewer={viewer} review={review} />
    </Panel>
  );
}

function Body({ data, viewer, review }: Props) {
  const { data: row, form, blocker, number, extension } = review;
  const isStudent = viewer.user.role === "student";
  const isLeader = data.team.leaderId === viewer.user.id;
  const status = row?.status;
  const frozen = status === "submitted" || status === "completed";
  if (notYet(review)) {
    return <p className="text-muted-foreground">{form.state === "closed" ? "Not released yet. You will get a notification when the admin opens it." : blocker}</p>;
  }
  // A submitted review can still be improved, until the mentor completes it.
  const canEdit = isStudent && !viewer.readOnly && data.team.cycle.active && form.state === "open" && !blocker && status !== "completed";
  // The one still standing is already shown in red above.
  const earlier = status === "rejected" ? review.sentBack.slice(0, -1) : review.sentBack;
  // Students get the standing comment; the mentor and admin get every one, newest first.
  const comments: { id: string; feedback: string; at?: Date }[] =
    !isStudent && review.comments.length ? review.comments.toReversed() : row?.feedback ? [{ id: "latest", feedback: row.feedback }] : [];
  const allWritten = data.members.every((m) => row?.contributions.some((c) => c.userId === m.userId));

  const entryFor = (userId: string) => row?.contributions.find((c) => c.userId === userId);
  const self = data.members.filter((m) => m.userId === viewer.user.id);
  const others = data.members.filter((m) => m.userId !== viewer.user.id);

  function entryOf(member: Data["members"][number], mine: boolean) {
    const entry = entryFor(member.userId);
    const id = `${number}-${member.userId}`;
    const form = mine && (
      <ApiForm key={entry?.text} url="/api/reviews/entry" label="Save entry" done="Entry saved" box={{ id: `entry-${id}`, name: "text", required: true, maxLength: 5000, defaultValue: entry?.text, placeholder: "What did this person do for this review? For example: designed the database, built the login page and tested it." }}>
        <input type="hidden" name="teamId" value={data.team.id} />
        <input type="hidden" name="number" value={number} />
        <input type="hidden" name="userId" value={member.userId} />
        <Label htmlFor={`entry-${id}`} className="sr-only">
          Contribution of {member.user.name}
        </Label>
      </ApiForm>
    );
    const attach = mine && entry && entry.uploads.length < 5 && (
      <Upload id={`files-${id}`} label="Attach a file" teamId={data.team.id} topicId={null} contributionId={entry.id} />
    );
    return (
      <div key={member.userId} className="overflow-hidden rounded-xl border bg-white">
        {mine && entry ? (
          <EntryEditor key={entry.text} name={member.user.name} text={entry.text}>
            {form}
          </EntryEditor>
        ) : (
          <>
            <MemberHeader name={member.user.name} />
            <div className="flex flex-col gap-2 px-4 py-3">
              {mine ? form : <p className={cn("break-words whitespace-pre-wrap", !entry && "text-muted-foreground")}>{entry?.text ?? "No entry yet."}</p>}
              {mine && !entry && <p className="text-sm text-muted-foreground">Save the entry first, then you can attach a file.</p>}
            </div>
          </>
        )}
        {(!!entry?.uploads.length || attach) && (
          <div className="flex flex-col gap-2 border-t px-4 py-3">
            {entry?.uploads.map((file) => (
              <div key={file.id} className="flex items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2">
                <a href={`/api/files/${file.id}`} className={`${LINK} min-w-0 break-all`}>
                  {file.name}
                </a>
                {mine && <ApiForm url={`/api/files/${file.id}/remove`} label="Remove file" variant="danger" compact icon done="File removed" confirm={`Remove ${file.name}?`} />}
              </div>
            ))}
            {attach}
          </div>
        )}
      </div>
    );
  }

  function submitForm(label: string) {
    return (
      <ApiForm url="/api/reviews/submit" label={label} done="Review submitted" disabled={!allWritten} confirm="Submit this review to your mentor?">
        <input type="hidden" name="teamId" value={data.team.id} />
        <input type="hidden" name="number" value={number} />
        <PercentSlider id={`completion-${number}`} label="Project completion" value={row?.completion} />
        {!allWritten && <p className="text-sm text-muted-foreground">Every member needs an entry first.</p>}
      </ApiForm>
    );
  }

  const commentBox = comments.length > 0 && (
    <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3">
      <p className="flex items-center gap-2 font-semibold">
        <MessageSquareTextIcon className="size-4 shrink-0" aria-hidden="true" />
        {isStudent ? "Mentor's comment" : "Comment history"}
      </p>
      <ol className="flex flex-col gap-2">
        {comments.map((c) => (
          <li key={c.id} className="rounded-md border bg-white px-3 py-2">
            <p className="font-medium break-words whitespace-pre-wrap">{c.feedback}</p>
            {c.at && <p className="text-xs text-muted-foreground">{showTime(c.at)}</p>}
          </li>
        ))}
      </ol>
    </div>
  );

  return (
    <>
      {status === "rejected" && (
        <div className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
          <p className="flex items-center gap-2 font-semibold text-destructive">
            <Undo2Icon className="size-4 shrink-0" aria-hidden="true" />
            {isStudent ? "Your mentor sent this back. Fix it and submit again." : "Sent back to the team"}
          </p>
          <p className="rounded-md border bg-white px-3 py-2 font-medium break-words whitespace-pre-wrap">Reason: {row!.reason}</p>
        </div>
      )}
      {isStudent && commentBox}
      {!isStudent && earlier.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
          <p className="flex items-center gap-2 font-semibold text-warning">
            <Undo2Icon className="size-4 shrink-0" aria-hidden="true" />
            Sent back before. Check these were fixed.
          </p>
          <ol className="flex flex-col gap-2">
            {earlier.map((r) => (
              <li key={r.id} className="rounded-md border bg-white px-3 py-2">
                <p className="font-medium break-words whitespace-pre-wrap">{r.reason}</p>
                <p className="text-xs text-muted-foreground">{showTime(r.at)}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
      {row?.completion != null && !(!isStudent && status === "submitted" && data.team.cycle.active) && (
        <div className="flex items-center gap-3">
          <Donut percent={row.completion} />
          <p className="font-medium">Project completion</p>
        </div>
      )}
      {/* New links are set in the chat; ones already saved on a review still show. */}
      {row && <MeetLink url={row.meetLink} teamId={data.team.id} number={number} canSet={false} />}

      {!canEdit ? (
        data.members.map((m) => entryOf(m, false))
      ) : (
        <>
          {self.map((m) => entryOf(m, true))}
          {/* The leader can edit any written entry; a teammate only reads it. */}
          {others.filter((m) => entryFor(m.userId)).map((m) => entryOf(m, isLeader))}
          {isLeader && (
            <MemberPicker
              id={`teammate-${number}`}
              members={others.filter((m) => !entryFor(m.userId)).map((m) => ({ userId: m.userId, name: m.user.name, form: entryOf(m, true) }))}
            />
          )}
        </>
      )}

      {canEdit &&
        isLeader &&
        (status !== "submitted" ? (
          submitForm(`Submit ${reviewName(number)}`)
        ) : (
          // Keyed by the submission, so saving closes it again.
          <details key={row!.submittedAt?.getTime()}>
            <summary className={cn(buttonVariants({ variant: "outline" }), "w-full cursor-pointer list-none sm:w-fit [&::-webkit-details-marker]:hidden")}>
              <PencilIcon aria-hidden="true" />
              Edit review
            </summary>
            <div className="mt-3">{submitForm("Save changes")}</div>
          </details>
        ))}

      {isStudent && !frozen && form.state === "locked" &&
        (extension?.status === "pending" ? (
          <p>Extension requested. Waiting for the admin.</p>
        ) : isLeader ? (
          <ApiForm url="/api/topics/extension" label="Request Extension" done="Extension requested">
            <input type="hidden" name="teamId" value={data.team.id} />
            <input type="hidden" name="form" value={`review${number}`} />
            <Label htmlFor={`reason-${number}`}>Reason</Label>
            <Textarea id={`reason-${number}`} name="reason" placeholder="Why does your team need more time?" required minLength={3} maxLength={500} />
          </ApiForm>
        ) : (
          <p className="text-sm">Your leader can ask for an extension.</p>
        ))}

      {!isStudent && commentBox}

      {!isStudent && data.team.cycle.active && status === "submitted" && (
        <ApiForm key={review.comments.length} url="/api/reviews/feedback" label="Send comment" done="Comment sent" className="border-t pt-3" box={{ id: `comment-${number}`, name: "feedback", required: true, maxLength: 2000, className: "min-h-16", placeholder: "What should the team know or improve?" }}>
          <input type="hidden" name="teamId" value={data.team.id} />
          <input type="hidden" name="number" value={number} />
          <Label htmlFor={`comment-${number}`}>Comment without sending back</Label>
        </ApiForm>
      )}

      {status === "completed" && <Marks data={data} viewer={viewer} review={review} />}

      {!isStudent && data.team.cycle.active && frozen && (
        <>
          {status === "completed" ? (
            <details>
              <summary className="cursor-pointer py-1 font-medium">Correct the marks</summary>
              <Evaluate data={data} viewer={viewer} review={review} />
            </details>
          ) : (
            <>
              <Evaluate data={data} viewer={viewer} review={review} />
              <ApiForm url="/api/reviews/reject" label="Send back" variant="destructive" done="Sent back to the team" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3">
                <p className="flex items-center gap-2 font-semibold text-destructive">
                  <Undo2Icon className="size-4 shrink-0" aria-hidden="true" />
                  Something wrong? Send it back to the team
                </p>
                <input type="hidden" name="teamId" value={data.team.id} />
                <input type="hidden" name="number" value={number} />
                <Label htmlFor={`reject-${number}`}>Reason for sending it back</Label>
                <Textarea id={`reject-${number}`} name="reason" className="bg-white" placeholder="What is wrong, and what should the team change?" required minLength={3} maxLength={2000} />
              </ApiForm>
            </>
          )}
        </>
      )}
    </>
  );
}

function Marks({ data, review }: Props) {
  const row = review.data!;
  return (
    <div className="flex flex-col gap-3 border-t pt-3">
      <p className="font-medium">Marks</p>
      {row.domain && (
        <p className="break-words text-sm">
          Domain: {row.domain}. Quality grade: {row.qualityGrade}. Nature: {row.nature}.
        </p>
      )}
      {(row.category || row.projectType) && (
        <p className="break-words text-sm">
          Category: {row.category ?? "not given"}. Project type: {row.projectType ?? "not given"}.
        </p>
      )}
      {row.remarks && <p className="break-words text-sm whitespace-pre-wrap">Remarks: {row.remarks}</p>}
      <MarkGrid
        categories={review.categories}
        last="Total"
        rows={data.members.flatMap((member) => {
          const marks = row.marks.find((m) => m.userId === member.userId)?.marks as Record<string, number> | undefined;
          if (!marks) return [];
          const total = `${Object.values(marks).reduce((a, b) => a + b, 0)} / ${review.categories.reduce((sum, c) => sum + c.max, 0)}`;
          return [{ id: member.userId, name: member.user.name, cells: review.categories.map((c) => marks[c.name] ?? 0), last: total }];
        })}
      />
    </div>
  );
}

// Students down, categories across. It scrolls sideways where they do not fit, with the names held in place.
function MarkGrid({
  categories,
  rows,
  last,
}: {
  categories: Review["categories"];
  rows: { id: string; name: string; cells: React.ReactNode[]; last?: React.ReactNode }[];
  last?: string; // heading of a closing column
}) {
  const name = "sticky left-0 z-10 bg-card px-2 py-2 text-left align-middle";
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full border-collapse text-sm">
        <thead className="bg-muted">
          <tr>
            <th scope="col" className={cn(name, "bg-muted font-medium")}>
              Student
            </th>
            {categories.map((c) => (
              <th key={c.name} scope="col" className="min-w-24 border-l px-2 py-2 text-center align-bottom font-medium">
                {c.name}
                <span className="block text-xs font-normal text-muted-foreground">out of {c.max}</span>
              </th>
            ))}
            {last && (
              <th scope="col" className="border-l px-2 py-2 text-center align-bottom font-medium">
                {last}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t">
              <th scope="row" className={cn(name, "max-w-40 break-words font-medium")}>
                {r.name}
              </th>
              {r.cells.map((cell, i) => (
                <td key={categories[i].name} className="border-l px-2 py-1.5 text-center">
                  {cell}
                </td>
              ))}
              {last && <td className="border-l px-2 py-1.5 text-center font-medium whitespace-nowrap">{r.last}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Evaluate({ data, review }: Props) {
  const { number, categories } = review;
  const row = review.data!;
  const text = (name: keyof typeof CHOICES, label: string, fallback = "", required = true) => (
    <>
      <Label htmlFor={`${name}-${number}`}>{label}</Label>
      <Input id={`${name}-${number}`} name={name} list={`${name}-${number}-choices`} required={required} maxLength={100} defaultValue={row[name] ?? fallback} />
      <datalist id={`${name}-${number}-choices`}>
        {CHOICES[name].map((choice) => (
          <option key={choice} value={choice} />
        ))}
      </datalist>
    </>
  );
  return (
    <ApiForm url="/api/reviews/evaluate" label="Accept and save marks" done="Marks saved" confirm="Save these marks?">
      <input type="hidden" name="teamId" value={data.team.id} />
      <input type="hidden" name="number" value={number} />
      {number === 1 && (
        <>
          {text("category", "Category of project", "", false)}
          {text("projectType", "Project type", "", false)}
        </>
      )}
      {number > 1 && (
        <>
          {text("domain", "Domain of project", data.domains[0])}
          {text("qualityGrade", "Quality grade")}
          {text("nature", "Nature of project")}
        </>
      )}
      <PercentSlider id={`percent-${number}`} label="Completion percentage" value={row.completion} />
      {categories.map((c) => (
        <input key={c.name} type="hidden" name="categories[]" value={c.name} />
      ))}
      {data.members.map((member) => (
        <input key={member.userId} type="hidden" name="members[]" value={member.userId} />
      ))}
      <MarkGrid
        categories={categories}
        rows={data.members.map((member) => {
          const given = row.marks.find((m) => m.userId === member.userId)?.marks as Record<string, number> | undefined;
          return {
            id: member.userId,
            name: member.user.name,
            cells: categories.map((c) => (
              <Input
                key={c.name}
                name="marks[]"
                type="number"
                min={0}
                max={c.max}
                required
                aria-label={`${member.user.name}: ${c.name}`}
                defaultValue={given?.[c.name] ?? ""}
                className="mx-auto w-16 text-center"
              />
            )),
          };
        })}
      />
      <Label htmlFor={`remarks-${number}`}>Remarks (optional)</Label>
      <Textarea id={`remarks-${number}`} name="remarks" placeholder="Notes on the team's work (optional)" maxLength={2000} defaultValue={row.remarks ?? ""} />
    </ApiForm>
  );
}
