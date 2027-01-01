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
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MeetLink } from "@/components/meet-link";
import { MAX_FILES } from "@/modules/files/rules";
import { showTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Viewer } from "@/modules/auth/guard";
import type { topicPage } from "@/modules/topics";
import { AddTopic } from "./add-topic";
import { Chat } from "./chat";
import { DecisionFields } from "./decision-fields";
import { TopicDialog } from "./topic-dialog";
import { TopicFields } from "./topic-fields";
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
  approval_undone: "undid the approval",
};

// One page for both sides: the team edits, the mentor decides, both read the log and chat.
// `chat={false}` where the page puts the chat beside more than the topics.
export function TopicsView({ data, viewer, chat = true }: { data: Data; viewer: Viewer; chat?: boolean }) {
  const { team, topics, drafts, form, signedForm, extension } = data;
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
                <Textarea id="reason" name="reason" placeholder="Why does your team need more time?" required minLength={3} maxLength={500} />
              </ApiForm>
            ) : (
              <p className="text-sm">Your leader can ask for an extension.</p>
            )}
          </>
        ))}
    </TopicTurn>
    <div className={cn("grid items-start gap-4 md:gap-6", chat && "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}>
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      {approved && <Approval data={data} viewer={viewer} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-medium tracking-tight">{isStudent ? "Your topics" : "Topics"}</h2>
        {canEdit && (
          <AddTopic teamId={team.id} />
        )}
      </div>

      {drafts.map((draft) => (
        <Panel
          key={draft.id}
          data-testid={`draft-${draft.title}`}
          title={draft.title || "Untitled draft"}
          aside={<Status tone="neutral">Draft, not sent</Status>}
        >
          {draft.description && <p className="line-clamp-3 break-words text-muted-foreground">{plainText(draft.description)}</p>}
          <p className="text-sm text-muted-foreground">
            Saved {showTime(draft.updatedAt)}. Only your team sees it.
            {draft.links.length > 0 && ` ${draft.links.length} ${draft.links.length === 1 ? "link" : "links"}.`}
          </p>
          {!viewer.readOnly && team.cycle.active && (
            <div className="flex flex-wrap items-start gap-2">
              {canEdit && <AddTopic teamId={team.id} draft={draft} />}
              <ApiForm url={`/api/topics/drafts/${draft.id}/remove`} label="Delete draft" variant="danger" compact done="Draft deleted" confirm="Delete this draft? This cannot be undone." />
            </div>
          )}
        </Panel>
      ))}
      {sorted.map((topic) => (
        <TopicCard key={topic.id} topic={topic} viewer={viewer} canEdit={canEdit} decided={!!approved} active={team.cycle.active} />
      ))}
      {!topics.length && !drafts.length && (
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
          <BlankForm />
      </Panel>

      <ProjectFiles data={data} canEdit={isLeader && team.cycle.active && !viewer.readOnly} />
      </div>

      {chat && (
        <Panel title={<Titled icon={MessageSquareIcon}>Chat</Titled>} aside={<MeetLink url={team.meetLink} teamId={team.id} canSet={isLeader && team.cycle.active && !viewer.readOnly} />} className="lg:sticky lg:top-6">
          <Chat key={team.id} teamId={team.id} />
        </Panel>
      )}
    </div>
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
  const latest = topic.events.findLast((e) => e.feedback && (e.action !== "approved" || topic.status === "approved"));

  // The team has to act on this one, so it takes the accent instead of the warning colour.
  const respond = isStudent && editable && topic.status === "changes_requested";

  const canDecide = !isStudent && active && !decided && topic.status !== "rejected";

  return (
    <Panel
      data-testid={`topic-${topic.title}`}
      title={topic.title}
      aside={<TopicStatusBadge status={topic.status} tone={respond ? "accent" : undefined} />}
      className={respond ? "ring-2 ring-brand" : undefined}
    >
      <p className="line-clamp-3 break-words text-muted-foreground">{plainText(topic.description)}</p>
      {topic.uploads.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {topic.uploads.map((file) => (
            <li key={file.id}>
              <FileLink id={file.id} name={file.name} />
            </li>
          ))}
        </ul>
      )}
      {topic.links.length > 0 && (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <LinkIcon className="size-4" aria-hidden="true" />
          {topic.links.length} {topic.links.length === 1 ? "link" : "links"}
        </p>
      )}
      {latest && (topic.status === "changes_requested" || topic.status === "rejected") && <Feedback event={latest} status={topic.status} />}
      <TopicDialog
        respond={respond}
        decide={canDecide && !viewer.readOnly && topic.status === "pending"}
        title={topic.title}
        saved={JSON.stringify([topic.title, topic.description, topic.links])}
        lead={
          <>
            <TopicStatusBadge status={topic.status} />
            {latest && <Feedback event={latest} status={topic.status} />}
          </>
        }
        form={
          editable && (
            <>
              <ApiForm url={`/api/topics/${topic.id}`} label="Save changes" done="Changes saved">
                <TopicFields prefix={topic.id} topic={topic} />
              </ApiForm>
              <section className="flex flex-col gap-2">
                <Heading icon={PaperclipIcon}>Files</Heading>
                {!topic.uploads.length && <p className="text-sm text-muted-foreground">No files yet.</p>}
                {topic.uploads.map((file) => (
                  <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2">
                    <FileLink id={file.id} name={file.name} />
                    <ApiForm url={`/api/files/${file.id}/remove`} label="Remove file" variant="danger" compact icon done="File removed" confirm={`Remove ${file.name}?`} />
                  </div>
                ))}
                {topic.uploads.length < MAX_FILES && (
                  <Upload id={`file-${topic.id}`} label={`Attach a file (up to ${MAX_FILES}, 10 MB each)`} teamId={topic.teamId} topicId={topic.id} />
                )}
              </section>
            </>
          )
        }
      >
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

        {topic.uploads.length > 0 && (
          <section className="flex flex-col gap-2">
            <Heading icon={PaperclipIcon}>Files</Heading>
            {topic.uploads.map((file) => (
              <div key={file.id} className="rounded-lg border bg-white px-3 py-2">
                <FileLink id={file.id} name={file.name} />
              </div>
            ))}
          </section>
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

        {canDecide && (
          <Panel id="topic-decision" title="Your decision" className="mt-4 scroll-mt-20">
            {latest && <Feedback event={latest} status={topic.status} />}
            {/* A fresh form after each send, so the old text is not sent twice. */}
            <ApiForm key={topic.events.length} url={`/api/topics/${topic.id}/decision`} label="Send decision" done="Decision sent" confirm="Send this decision? Rejecting cannot be undone.">
              <input type="hidden" name="version" value={topic.version} />
              <DecisionFields topicId={topic.id} />
            </ApiForm>
          </Panel>
        )}
      </TopicDialog>
    </Panel>
  );
}

function Feedback({ event, status }: { event: Topic["events"][number]; status: Topic["status"] }) {
  return (
    <div className={cn("rounded-lg p-3 break-words", status === "changes_requested" ? "bg-brand-soft" : "bg-muted")}>
      <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
        <MessageSquareIcon className="size-4 shrink-0" aria-hidden="true" />
        {event.actor.name} {actionText[event.action]}, {showTime(event.createdAt)}
      </p>
      <p className="mt-2 rounded-md border bg-white px-3 py-2 font-medium whitespace-pre-wrap">{event.feedback}</p>
    </div>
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

// Screen readers get "required" from the input or the text beside it.
function Required() {
  return (
    <span className="text-destructive" aria-hidden="true">
      *
    </span>
  );
}

function BlankForm() {
  return (
    <a href="/topic-approval-form.docx" download className={`${BLUE_LINK} w-fit text-sm`}>
      <DownloadIcon className="mr-1.5 inline size-4 align-[-3px]" aria-hidden="true" />
      Download the blank topic approval form
    </a>
  );
}

function TopicStatusBadge({ status, tone = statusTone[status] }: { status: Topic["status"]; tone?: Tone }) {
  const Icon = statusIcon[status];
  return (
    <Status tone={tone}>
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
            <ApiForm url={`/api/files/${file.id}/remove`} label="Remove file" variant="danger" compact icon done="File removed" confirm={`Remove ${file.name}?`} />
          )}
        </div>
      ))}
      {canEdit && files.length < MAX_FILES && (
        <Upload id="project-file" label={`Add a project file (up to ${MAX_FILES}, 10 MB each)`} teamId={team.id} topicId={null} project />
      )}
    </Panel>
  );
}

function GithubForm({ team }: { team: Data["team"] }) {
  return (
    <ApiForm url="/api/topics/github" label="Save GitHub link" done="GitHub link saved">
      <input type="hidden" name="teamId" value={team.id} />
      <Label htmlFor="github">
        GitHub repository<Required />
      </Label>
      <p className="text-sm text-muted-foreground">Add it once. It is used for every review; change it only if the repository moves.</p>
      <Input id="github" name="url" type="url" placeholder="https://github.com/owner/project" required defaultValue={team.githubUrl ?? ""} />
    </ApiForm>
  );
}

// After approval: the signed form (leader) and the GitHub link (any member).
function Approval({ data, viewer }: { data: Data; viewer: Viewer }) {
  const { team, signedForm, topics } = data;
  const approved = topics.find((t) => t.status === "approved")!;
  const isStudent = viewer.user.role === "student";
  const isLeader = team.leaderId === viewer.user.id;
  return (
    <Panel title={<Titled icon={BadgeCheckIcon}>Topic approval</Titled>} className={isLeader && !signedForm ? "ring-2 ring-brand" : undefined}>
        <section className="flex flex-col gap-3 rounded-lg bg-brand-soft p-3">
          <Heading icon={FileTextIcon}>
            Signed approval form{isStudent && !signedForm && <Required />}
          </Heading>
          {signedForm ? (
            <>
              <p className="text-sm break-all">{signedForm.name}</p>
              {/* The file route always sends it as an attachment. */}
              <a href={`/api/files/${signedForm.id}`} className={cn(buttonVariants(), "w-full sm:w-fit")}>
                <DownloadIcon aria-hidden="true" />
                Download signed form
              </a>
            </>
          ) : (
            <p className="font-medium">
              {!isStudent ? "The signed approval form is not uploaded yet." : isLeader ? "Upload the signed topic approval form." : "Your leader uploads the signed topic approval form."}
            </p>
          )}
          {isStudent && <BlankForm />}
          {isLeader && (
            <Upload id="signed-form" label={signedForm ? "Replace signed form" : "Signed approval form (10 MB or less)"} teamId={team.id} topicId={null} />
          )}
        </section>
        {/* Mentors have it at the top of the page, with the reviews. */}
        {isStudent &&
          (team.githubUrl ? (
            <>
              <p>
                <ExternalLink href={team.githubUrl}>{team.githubUrl}</ExternalLink>
              </p>
              {/* Keyed so it closes again after a save. */}
              <details key={team.githubUrl}>
                <summary className="cursor-pointer py-1 text-sm">Change GitHub link</summary>
                <GithubForm team={team} />
              </details>
            </>
          ) : (
            <GithubForm team={team} />
          ))}
        {!isStudent && team.cycle.active && (
          <ApiForm
            url={`/api/topics/${approved.id}/decision`}
            label="Undo approval"
            variant="outline"
            compact
            done="Approval undone"
            confirm="Undo this approval? The topic goes back to waiting, and any signed form moves to project files."
          >
            <input type="hidden" name="decision" value="undo" />
            <input type="hidden" name="version" value={approved.version} />
          </ApiForm>
        )}
    </Panel>
  );
}
