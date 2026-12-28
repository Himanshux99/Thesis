import {
  CircleXIcon,
  BadgeCheckIcon,
  CircleCheckIcon,
  ClockIcon,
  FolderIcon,
  DownloadIcon,
  FileTextIcon,
  HistoryIcon,
  ImageIcon,
  LightbulbIcon,
  LinkIcon,
  MessageSquareIcon,
  PaperclipIcon,
  PencilIcon,
} from "lucide-react";
import { BLUE_LINK, ExternalLink, Markdown, plainText } from "@/components/markdown";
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
import { cn } from "@/lib/utils";
import type { Viewer } from "@/modules/auth/guard";
import type { topicPage } from "@/modules/topics";
import { AddTopic } from "./add-topic";
import { Chat } from "./chat";
import { MarkdownField } from "./markdown-field";
import { TopicDialog } from "./topic-dialog";
import { TopicTurn } from "./turn";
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
const statusIcon = { pending: ClockIcon, changes_requested: PencilIcon, rejected: CircleXIcon, approved: CircleCheckIcon };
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

  // Topics that need an answer come first; rejected ones last.
  const order = { approved: 0, changes_requested: 1, pending: 2, rejected: 3 };
  const sorted = [...topics].sort((a, b) => order[a.status] - order[b.status]);

  return (
    <>
    <TopicTurn topics={topics} form={form} mentor={!isStudent} canAct={!viewer.readOnly && team.cycle.active}>
      {isStudent && !viewer.readOnly && team.cycle.active && !approved && form.state === "locked" &&
        (extension?.status === "pending" ? (
          <p>Extension requested. Waiting for the admin.</p>
        ) : (
          <>
            {extension?.status === "rejected" && <p className="text-sm">Your last extension request was rejected.</p>}
            {isLeader ? (
              <ApiForm url="/api/topics/extension" label="Request Extension" done="Extension requested" className="max-w-md">
                <input type="hidden" name="teamId" value={team.id} />
                <Label htmlFor="reason">Reason</Label>
                <Textarea id="reason" name="reason" required minLength={3} maxLength={500} />
              </ApiForm>
            ) : (
              <p className="text-sm">Your leader can ask for an extension.</p>
            )}
          </>
        ))}
    </TopicTurn>
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      {approved && <Approval data={data} viewer={viewer} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-medium tracking-tight">{isStudent ? "Your topics" : "Topics"}</h2>
        {canEdit && (
          <AddTopic teamId={team.id}>
            <Fields prefix="new" />
          </AddTopic>
        )}
      </div>

      {sorted.map((topic) => (
        <TopicCard key={topic.id} topic={topic} viewer={viewer} canEdit={canEdit} decided={!!approved} active={team.cycle.active} />
      ))}
      {!topics.length && (
        <Empty icon={LightbulbIcon} title="No topics yet.">
          {canEdit ? "Use Add topic above. Your mentor reviews each one." : isStudent ? "Topics can be added while the topic form is open." : "The team has not added a topic."}
        </Empty>
      )}

      <Panel
        title={
          <>
            Team <span className="font-mono">{team.code}</span>
          </>
        }
      >
          <p className="break-words text-sm">{data.members.join(", ")}</p>
          <p className="break-words text-sm">Mentor: {data.mentor}</p>
          <MeetLink url={team.meetLink} teamId={team.id} canSet={isLeader && team.cycle.active} />
          <a href="/topic-approval-form.docx" download className={`${BLUE_LINK} w-fit text-sm`}>
            <DownloadIcon className="mr-1.5 inline size-4 align-[-3px]" aria-hidden="true" />
            Download the blank topic approval form
          </a>
      </Panel>

      <ProjectFiles data={data} canEdit={isLeader && team.cycle.active && !viewer.readOnly} />
      </div>

      <Panel title={<Titled icon={MessageSquareIcon}>Chat</Titled>} className="lg:sticky lg:top-6">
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
    </>
  );
}

function Fields({ prefix, topic }: { prefix: string; topic?: Topic }) {
  return (
    <>
      <Label htmlFor={`${prefix}-title`}>Title</Label>
      <Input id={`${prefix}-title`} name="title" required maxLength={200} defaultValue={topic?.title} />
      <MarkdownField id={`${prefix}-description`} name="description" defaultValue={topic?.description} />
      <Label htmlFor={`${prefix}-links`}>Links, one per line (optional)</Label>
      <Textarea id={`${prefix}-links`} name="links" maxLength={3000} defaultValue={topic?.links.join("\n")} />
    </>
  );
}

function FileLink({ id, name }: { id: string; name: string }) {
  const Icon = /\.(png|jpe?g|gif|webp)$/i.test(name) ? ImageIcon : FileTextIcon;
  return (
    <a href={`/api/files/${id}`} className={`${BLUE_LINK} break-all`}>
      <Icon className="mr-1.5 inline size-4 align-[-3px]" aria-hidden="true" />
      {name}
    </a>
  );
}

function TopicCard({ topic, viewer, canEdit, decided, active }: { topic: Topic; viewer: Viewer; canEdit: boolean; decided: boolean; active: boolean }) {
  const isStudent = viewer.user.role === "student";
  const editable = canEdit && topic.status !== "rejected";
  const latest = topic.events.findLast((e) => e.feedback);

  return (
    <Panel data-testid={`topic-${topic.title}`} title={topic.title} aside={<TopicStatusBadge status={topic.status} />}>
      <p className="line-clamp-3 break-words text-muted-foreground">{plainText(topic.description)}</p>
      {(topic.uploads.length > 0 || topic.links.length > 0) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {topic.uploads.length > 0 && (
            <span className="flex items-center gap-1.5">
              <PaperclipIcon className="size-4" aria-hidden="true" />
              {topic.uploads.length} {topic.uploads.length === 1 ? "file" : "files"}
            </span>
          )}
          {topic.links.length > 0 && (
            <span className="flex items-center gap-1.5">
              <LinkIcon className="size-4" aria-hidden="true" />
              {topic.links.length} {topic.links.length === 1 ? "link" : "links"}
            </span>
          )}
        </p>
      )}
      <TopicDialog title={topic.title}>
        <TopicStatusBadge status={topic.status} />
        {latest && (
          <div className={cn("rounded-lg p-3 break-words", topic.status === "changes_requested" ? "bg-brand-soft" : "bg-muted")}>
            <p className="flex items-start gap-2 text-sm font-medium">
              <MessageSquareIcon className="size-4 shrink-0" aria-hidden="true" />
              {latest.actor.name} {actionText[latest.action]}, {showTime(latest.createdAt)}
            </p>
            <p className="whitespace-pre-wrap">{latest.feedback}</p>
          </div>
        )}
        <Markdown>{topic.description}</Markdown>

        {topic.links.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <Heading icon={LinkIcon}>Links</Heading>
            {topic.links.map((link, i) => (
              <p key={i}>
                <ExternalLink href={link}>{link}</ExternalLink>
              </p>
            ))}
          </section>
        )}

        {(topic.uploads.length > 0 || editable) && (
          <section className="flex flex-col gap-2">
            <Heading icon={PaperclipIcon}>Files</Heading>
            {!topic.uploads.length && <p className="text-sm text-muted-foreground">No files yet.</p>}
            {topic.uploads.map((file) => (
              <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2">
                <FileLink id={file.id} name={file.name} />
                {editable && (
                  <ApiForm url={`/api/files/${file.id}/remove`} label="Remove file" variant="ghost" compact done="File removed" confirm={`Remove ${file.name}?`} />
                )}
              </div>
            ))}
            {editable && topic.uploads.length < MAX_FILES && (
              <Upload id={`file-${topic.id}`} label={`Attach a file (up to ${MAX_FILES}, 10 MB each)`} teamId={topic.teamId} topicId={topic.id} />
            )}
          </section>
        )}

        {editable && (
          <details open={topic.status === "changes_requested"}>
            <summary className="cursor-pointer py-1 font-medium">
              <PencilIcon className="mr-2 inline size-4 align-[-2px]" aria-hidden="true" />
              Edit topic
            </summary>
            <ApiForm key={JSON.stringify([topic.title, topic.description, topic.links])} url={`/api/topics/${topic.id}`} label="Save changes" done="Changes saved">
              <Fields prefix={topic.id} topic={topic} />
            </ApiForm>
          </details>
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
          <summary className="cursor-pointer py-1 text-sm">
            <HistoryIcon className="mr-2 inline size-4 align-[-2px]" aria-hidden="true" />
            History ({topic.events.length})
          </summary>
          <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
            {topic.events.map((e) => (
              <li key={e.id} className="break-words">
                {e.actor.name} {actionText[e.action] ?? e.action}, {showTime(e.createdAt)}
                {e !== latest && e.feedback && <span className="block whitespace-pre-wrap">Feedback: {e.feedback}</span>}
                <Change data={e.data} />
              </li>
            ))}
          </ul>
        </details>
      </TopicDialog>
    </Panel>
  );
}

function Titled({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <>
      <Icon className="mr-2 inline size-4 align-[-2px] text-brand" aria-hidden="true" />
      {children}
    </>
  );
}

function TopicStatusBadge({ status }: { status: Topic["status"] }) {
  const Icon = statusIcon[status];
  return (
    <Status tone={statusTone[status]}>
      <Icon className="mr-1 inline size-3.5 align-[-2.5px]" aria-hidden="true" />
      {statusText[status]}
    </Status>
  );
}

function Heading({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 font-medium">
      <Icon className="size-4 text-brand" aria-hidden="true" />
      {children}
    </h3>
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
    <Panel title={<Titled icon={FolderIcon}>Project files</Titled>}>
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
    <Panel title={<Titled icon={BadgeCheckIcon}>Topic approval</Titled>}>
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
          <p>
            <ExternalLink href={team.githubUrl}>{team.githubUrl}</ExternalLink>
          </p>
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
