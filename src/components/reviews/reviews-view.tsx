import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { ApiForm } from "@/components/api-form";
import { LINK, Panel, Status, type Tone } from "@/components/blocks";
import { MeetLink } from "@/components/meet-link";
import { Upload } from "@/components/topics/upload";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { showTime } from "@/lib/time";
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
  return data.reviews.map((review) => (
    <Panel key={review.number} data-testid={`review-${review.number}`} title={reviewName(review.number)}>
      <Body data={data} viewer={viewer} review={review} />
    </Panel>
  ));
}

function Body({ data, viewer, review }: Props) {
  const { data: row, form, blocker, number, extension } = review;
  const isStudent = viewer.user.role === "student";
  const isLeader = data.team.leaderId === viewer.user.id;
  const status = row?.status;
  const frozen = status === "submitted" || status === "completed";
  if (!row && (form.state === "closed" || blocker)) {
    return <p className="text-muted-foreground">{form.state === "closed" ? "Not released yet. You will get a notification when the admin opens it." : blocker}</p>;
  }
  // A submitted review can still be improved, until the mentor completes it.
  const canEdit = isStudent && !viewer.readOnly && data.team.cycle.active && form.state === "open" && !blocker && status !== "completed";
  const allWritten = data.members.every((m) => row?.contributions.some((c) => c.userId === m.userId));

  return (
    <>
      <Status tone={status ? statusTone[status] : "neutral"}>{status ? statusText[status] : "Not started"}</Status>
      {!frozen && form.deadline && (
        <p className="text-sm">
          {form.state === "locked" ? "The form closed on" : "Open until"} {showTime(form.deadline)}.
        </p>
      )}
      {status === "rejected" && <p className="break-words">Reason: {row!.reason}</p>}
      {row?.completion != null && <p>Project completion: {row.completion}%</p>}
      {row?.feedback && <p className="break-words whitespace-pre-wrap">Mentor&apos;s comment: {row.feedback}</p>}
      {row && <MeetLink url={row.meetLink} teamId={data.team.id} number={number} canSet={isLeader && data.team.cycle.active && !viewer.readOnly} />}

      {data.members.map((member) => {
        const entry = row?.contributions.find((c) => c.userId === member.userId);
        const mine = canEdit && (isLeader || member.userId === viewer.user.id);
        const id = `${number}-${member.userId}`;
        return (
          <div key={member.userId} className="flex flex-col gap-2 border-t pt-3">
            <p className="break-words font-medium">{member.user.name}</p>
            {!mine && <p className="break-words whitespace-pre-wrap">{entry?.text ?? "No entry yet."}</p>}
            {entry?.uploads.map((file) => (
              <div key={file.id} className="flex flex-col gap-1">
                <a href={`/api/files/${file.id}`} className={`${LINK} break-all`}>
                  {file.name}
                </a>
                {mine && <ApiForm url={`/api/files/${file.id}/remove`} label="Remove file" variant="ghost" compact done="File removed" confirm={`Remove ${file.name}?`} />}
              </div>
            ))}
            {mine && (
              <>
                <ApiForm key={entry?.text} url="/api/reviews/entry" label="Save entry" done="Entry saved">
                  <input type="hidden" name="teamId" value={data.team.id} />
                  <input type="hidden" name="number" value={number} />
                  <input type="hidden" name="userId" value={member.userId} />
                  <Label htmlFor={`entry-${id}`}>Contribution of {member.user.name}</Label>
                  <Textarea id={`entry-${id}`} name="text" required maxLength={5000} defaultValue={entry?.text} />
                </ApiForm>
                {entry && entry.uploads.length < 5 && (
                  <Upload id={`files-${id}`} label="Attach a file" teamId={data.team.id} topicId={null} contributionId={entry.id} />
                )}
              </>
            )}
          </div>
        );
      })}

      {canEdit && isLeader && (
        <ApiForm url="/api/reviews/submit" label={`${status === "submitted" ? "Resubmit" : "Submit"} ${reviewName(number)}`} done="Review submitted" confirm="Submit this review to your mentor?">
          <input type="hidden" name="teamId" value={data.team.id} />
          <input type="hidden" name="number" value={number} />
          <Label htmlFor={`completion-${number}`}>Project completion, %</Label>
          <Input id={`completion-${number}`} name="completion" type="number" min={0} max={100} required defaultValue={row?.completion ?? ""} />
          {!allWritten && <p className="text-sm text-muted-foreground">Every member needs an entry first.</p>}
        </ApiForm>
      )}

      {isStudent && !frozen && form.state === "locked" &&
        (extension?.status === "pending" ? (
          <p>Extension requested. Waiting for the admin.</p>
        ) : isLeader ? (
          <ApiForm url="/api/topics/extension" label="Request Extension" done="Extension requested">
            <input type="hidden" name="teamId" value={data.team.id} />
            <input type="hidden" name="form" value={`review${number}`} />
            <Label htmlFor={`reason-${number}`}>Reason</Label>
            <Textarea id={`reason-${number}`} name="reason" required minLength={3} maxLength={500} />
          </ApiForm>
        ) : (
          <p className="text-sm">Your leader can ask for an extension.</p>
        ))}

      {!isStudent && data.team.cycle.active && status === "submitted" && (
        <ApiForm key={row!.feedback} url="/api/reviews/feedback" label="Send comment" variant="outline" done="Comment sent" className="border-t pt-3">
          <input type="hidden" name="teamId" value={data.team.id} />
          <input type="hidden" name="number" value={number} />
          <Label htmlFor={`comment-${number}`}>Comment without sending back</Label>
          <Textarea id={`comment-${number}`} name="feedback" required maxLength={2000} defaultValue={row!.feedback ?? ""} />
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
              <ApiForm url="/api/reviews/reject" label="Send back" variant="outline" done="Sent back to the team" className="border-t pt-4">
                <input type="hidden" name="teamId" value={data.team.id} />
                <input type="hidden" name="number" value={number} />
                <Label htmlFor={`reject-${number}`}>Reason for sending it back</Label>
                <Textarea id={`reject-${number}`} name="reason" required minLength={3} maxLength={2000} />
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
      {data.members.map((member) => {
        const marks = row.marks.find((m) => m.userId === member.userId)?.marks as Record<string, number> | undefined;
        if (!marks) return null;
        return (
          <div key={member.userId} className="text-sm">
            <p className="break-words font-medium">
              {member.user.name}: {Object.values(marks).reduce((a, b) => a + b, 0)} /{" "}
              {review.categories.reduce((sum, c) => sum + c.max, 0)}
            </p>
            <p className="break-words text-muted-foreground">
              {review.categories.map((c) => `${c.name} ${marks[c.name] ?? 0}/${c.max}`).join(", ")}
            </p>
          </div>
        );
      })}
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
          <p className="break-words text-sm">
            {new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}. Division{" "}
            {[...new Set(data.members.map((m) => m.user.division))].join(", ")}. Group {data.team.groupId}. Guide: {data.mentor}. Title:{" "}
            {data.title}
          </p>
          {text("domain", "Domain of project", data.domains[0])}
          {text("qualityGrade", "Quality grade")}
          {text("nature", "Nature of project")}
        </>
      )}
      <Label htmlFor={`percent-${number}`}>Completion percentage</Label>
      <Input id={`percent-${number}`} name="completion" type="number" min={0} max={100} required defaultValue={row.completion ?? ""} />
      {categories.map((c) => (
        <input key={c.name} type="hidden" name="categories[]" value={c.name} />
      ))}
      {data.members.map((member) => {
        const given = row.marks.find((m) => m.userId === member.userId)?.marks as Record<string, number> | undefined;
        return (
          <fieldset key={member.userId} className="flex flex-col gap-1">
            <legend className="mb-1 break-words font-medium">{member.user.name}</legend>
            <input type="hidden" name="members[]" value={member.userId} />
            {categories.map((c) => (
              <label key={c.name} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 break-words">
                  {c.name} ({c.max})
                </span>
                <Input name="marks[]" type="number" min={0} max={c.max} required defaultValue={given?.[c.name] ?? ""} className="w-20 shrink-0" />
              </label>
            ))}
          </fieldset>
        );
      })}
      <Label htmlFor={`remarks-${number}`}>Remarks (optional)</Label>
      <Textarea id={`remarks-${number}`} name="remarks" maxLength={2000} defaultValue={row.remarks ?? ""} />
    </ApiForm>
  );
}
