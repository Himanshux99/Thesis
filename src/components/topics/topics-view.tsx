import { LightbulbIcon } from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { Empty, Panel, Status, type Tone } from "@/components/blocks";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { MeetLink } from "@/components/meet-link";
import { MAX_FILES } from "@/modules/files/rules";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";
import { showTime } from "@/lib/time";
import type { Viewer } from "@/modules/auth/guard";
import type { topicPage } from "@/modules/topics";
import { Chat } from "./chat";
import { Upload } from "./upload";

type Data = Awaited<ReturnType<typeof topicPage>>;
type Topic = Data["topics"][number];

const statusText = {
  pending: "Waiting for the mentor",
  changes_requested: "Changes requested",
  rejected: "Rejected",
  approved: "Approved: final project topic",
};
const statusTone: Record<keyof typeof statusText, Tone> = { pending: "wait", changes_requested: "wait", rejected: "bad", approved: "done" };
const actionText: Record<string, string> = {
  created: "added the topic",
  edited: "edited the topic",
  file_added: "added a file",
  file_removed: "removed a file",
  approved: "approved the topic",
  changes_requested: "asked for changes",
  rejected: "rejected the topic",
};

// One page for both sides: the team edits, the mentor decides, both read the log and chat.
export function TopicsView({ data, viewer }: { data: Data; viewer: Viewer }) {
  const { team, topics, form, signedForm, extension } = data;
  const isStudent = viewer.user.role === "student";
  const isLeader = team.leaderId === viewer.user.id;
  const approved = topics.find((t) => t.status === "approved");
  const canEdit = isStudent && !viewer.readOnly && team.cycle.active && form.state === "open" && !approved;

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <Panel
        title={
          <>
            Topics, team <span className="font-mono">{team.code}</span>
          </>
        }
      >
          <p className="break-words text-sm">{data.members.join(", ")}</p>
          <p className="break-words text-sm">Mentor: {data.mentor}</p>
          <MeetLink url={team.meetLink} teamId={team.id} canSet={isLeader && team.cycle.active} />
          <a href="/topic-approval-form.docx" download className="w-fit text-sm font-medium underline underline-offset-4">
            Download the blank topic approval form
          </a>
          {!approved && (
            <p className="font-medium">
              {form.state === "closed" && "Topic submission is not open."}
              {form.state === "open" && (form.deadline ? `Topic form open until ${showTime(form.deadline)}.` : "Topic form open.")}
              {form.state === "locked" && `The topic form closed on ${showTime(form.deadline!)}.`}
            </p>
          )}
          {isStudent && !approved && form.state === "locked" &&
            (extension?.status === "pending" ? (
              <p>Extension requested. Waiting for the admin.</p>
            ) : (
              <>
                {extension?.status === "rejected" && <p className="text-sm">Your last extension request was rejected.</p>}
                {isLeader ? (
                  <ApiForm url="/api/topics/extension" label="Request Extension" done="Extension requested">
                    <input type="hidden" name="teamId" value={team.id} />
                    <Label htmlFor="reason">Reason</Label>
                    <Textarea id="reason" name="reason" required minLength={3} maxLength={500} />
                  </ApiForm>
                ) : (
                  <p className="text-sm">Your leader can ask for an extension.</p>
                )}
              </>
            ))}
      </Panel>

      {approved && <Approval data={data} viewer={viewer} />}

      {topics.map((topic) => (
        <TopicCard key={topic.id} topic={topic} viewer={viewer} canEdit={canEdit} decided={!!approved} active={team.cycle.active} />
      ))}
      {!topics.length && (
        <Empty icon={LightbulbIcon} title="No topics yet.">
          {canEdit ? "Add your first idea below. Your mentor reviews each one." : isStudent ? "Topics can be added while the topic form is open." : "The team has not added a topic."}
        </Empty>
      )}

      {canEdit && (
        <Panel title="Add a topic">
            {/* Remounts after each add, which empties the fields. */}
            <ApiForm key={topics.length} url="/api/topics" label="Add topic" done="Topic added">
              <input type="hidden" name="teamId" value={team.id} />
              <p className="text-sm text-muted-foreground">Three or more are recommended. You can attach files after adding.</p>
              <Fields prefix="new" />
            </ApiForm>
        </Panel>
      )}

      <ProjectFiles data={data} canEdit={isLeader && team.cycle.active && !viewer.readOnly} />
      </div>

      <Panel title="Chat" className="lg:sticky lg:top-6">
        <Chat
          teamId={team.id}
          threads={[
            { value: "", label: "Team chat" },
            ...topics.map((t) => ({ value: `topic:${t.id}`, label: `Topic: ${t.title}` })),
            ...REVIEWS.map((n) => ({ value: `review:${n}`, label: reviewName(n) })),
          ]}
        />
      </Panel>
    </div>
  );
}

function Fields({ prefix, topic }: { prefix: string; topic?: Topic }) {
  return (
    <>
      <Label htmlFor={`${prefix}-title`}>Title</Label>
      <Input id={`${prefix}-title`} name="title" required maxLength={200} defaultValue={topic?.title} />
      <Label htmlFor={`${prefix}-description`}>Description</Label>
      <Textarea id={`${prefix}-description`} name="description" required maxLength={5000} defaultValue={topic?.description} />
      <Label htmlFor={`${prefix}-links`}>Links, one per line (optional)</Label>
      <Textarea id={`${prefix}-links`} name="links" maxLength={3000} defaultValue={topic?.links.join("\n")} />
    </>
  );
}

function FileLink({ id, name }: { id: string; name: string }) {
  return (
    <a href={`/api/files/${id}`} className="break-all underline">
      {name}
    </a>
  );
}

function TopicCard({ topic, viewer, canEdit, decided, active }: { topic: Topic; viewer: Viewer; canEdit: boolean; decided: boolean; active: boolean }) {
  const isStudent = viewer.user.role === "student";
  const editable = canEdit && topic.status !== "rejected";
  const feedback = topic.events.filter((e) => e.feedback);

  return (
    <Panel data-testid={`topic-${topic.title}`} title={topic.title}>
        <Status tone={statusTone[topic.status]}>{statusText[topic.status]}</Status>
        <p className="break-words whitespace-pre-wrap">{topic.description}</p>
        {topic.links.map((link, i) => (
          <a key={i} href={link} target="_blank" rel="noopener noreferrer" className="break-all underline">
            {link}
          </a>
        ))}
        {topic.uploads.map((file) => (
          <div key={file.id} className="flex flex-col gap-1">
            <FileLink id={file.id} name={file.name} />
            {editable && (
              <ApiForm url={`/api/files/${file.id}/remove`} label="Remove file" variant="ghost" compact done="File removed" confirm={`Remove ${file.name}?`} />
            )}
          </div>
        ))}
        {feedback.map((e) => (
          <p key={e.id} className="break-words text-sm">
            {e.actor.name} ({actionText[e.action]}): {e.feedback}
          </p>
        ))}

        {editable && (
          <>
            {topic.uploads.length < 5 && (
              <Upload id={`file-${topic.id}`} label="Attach a file (up to 5, 10 MB each)" teamId={topic.teamId} topicId={topic.id} />
            )}
            <details>
              <summary className="cursor-pointer py-1 font-medium">Edit topic</summary>
              <ApiForm key={JSON.stringify([topic.title, topic.description, topic.links])} url={`/api/topics/${topic.id}`} label="Save changes" done="Changes saved">
                <Fields prefix={topic.id} topic={topic} />
              </ApiForm>
            </details>
          </>
        )}

        {!isStudent && active && !decided && topic.status !== "rejected" && (
          <ApiForm url={`/api/topics/${topic.id}/decision`} label="Send decision" done="Decision sent" confirm="Send this decision? Approving or rejecting cannot be undone.">
            <input type="hidden" name="version" value={topic.version} />
            <Label htmlFor={`decision-${topic.id}`}>Decision</Label>
            <NativeSelect id={`decision-${topic.id}`} name="decision" required defaultValue="">
              <NativeSelectOption value="" disabled>
                Choose
              </NativeSelectOption>
              <NativeSelectOption value="approve">Approve</NativeSelectOption>
              <NativeSelectOption value="changes">Request changes</NativeSelectOption>
              <NativeSelectOption value="reject">Reject</NativeSelectOption>
            </NativeSelect>
            <Label htmlFor={`feedback-${topic.id}`}>Feedback (optional)</Label>
            <Textarea id={`feedback-${topic.id}`} name="feedback" maxLength={2000} />
          </ApiForm>
        )}

        <details>
          <summary className="cursor-pointer py-1 text-sm">History ({topic.events.length})</summary>
          <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
            {topic.events.map((e) => (
              <li key={e.id} className="break-words">
                {e.actor.name} {actionText[e.action] ?? e.action}, {showTime(e.createdAt)}
                <Change data={e.data} />
              </li>
            ))}
          </ul>
        </details>
    </Panel>
  );
}

// What an edit or a file change touched.
function Change({ data }: { data: unknown }) {
  const { before, after, name } = (data ?? {}) as { before?: Record<string, unknown>; after?: Record<string, unknown>; name?: string };
  if (name) return <span className="block">{name}</span>;
  if (!before || !after) return null;
  return Object.keys(after)
    .filter((key) => String(before[key]) !== String(after[key]))
    .map((key) => (
      <span key={key} className="block whitespace-pre-wrap">
        {key} was: {String(before[key]) || "(empty)"}
      </span>
    ));
}

function ProjectFiles({ data, canEdit }: { data: Data; canEdit: boolean }) {
  const { team, files } = data;
  return (
    <Panel title="Project files">
      {!files.length && <p className="text-muted-foreground">No project files yet.{canEdit ? "" : " The team leader adds them."}</p>}
      {files.map((file) => (
        <div key={file.id} className="flex flex-col gap-1">
          <FileLink id={file.id} name={file.name} />
          {canEdit && (
            <ApiForm url={`/api/files/${file.id}/remove`} label="Remove file" variant="ghost" compact done="File removed" confirm={`Remove ${file.name}?`} />
          )}
        </div>
      ))}
      {canEdit && files.length < MAX_FILES && (
        <Upload id="project-file" label={`Add a project file (up to ${MAX_FILES}, 10 MB each)`} teamId={team.id} topicId={null} project />
      )}
    </Panel>
  );
}

// After approval: the signed form (leader) and the GitHub link (any member).
function Approval({ data, viewer }: { data: Data; viewer: Viewer }) {
  const { team, signedForm } = data;
  const isStudent = viewer.user.role === "student";
  const isLeader = team.leaderId === viewer.user.id;
  return (
    <Panel title="Topic approval">
        {signedForm ? (
          <p>
            Signed form: <FileLink id={signedForm.id} name={signedForm.name} />
          </p>
        ) : (
          <p>
            {!isStudent ? "The signed approval form is not uploaded yet." : isLeader ? "Upload the signed topic approval form." : "Your leader uploads the signed topic approval form."}
          </p>
        )}
        {isLeader && (
          <Upload id="signed-form" label={signedForm ? "Replace signed form" : "Signed approval form (10 MB or less)"} teamId={team.id} topicId={null} />
        )}
        {team.githubUrl && (
          <a href={team.githubUrl} target="_blank" rel="noopener noreferrer" className="break-all underline">
            {team.githubUrl}
          </a>
        )}
        {isStudent && (
          <ApiForm key={team.githubUrl} url="/api/topics/github" label="Save GitHub link" done="GitHub link saved">
            <input type="hidden" name="teamId" value={team.id} />
            <Label htmlFor="github">GitHub repository</Label>
            <Input id="github" name="url" type="url" placeholder="https://github.com/owner/project" required defaultValue={team.githubUrl ?? ""} />
          </ApiForm>
        )}
    </Panel>
  );
}
