import { Panel } from "@/components/blocks";
import { Chat } from "./chat";

// The page on the left, the team's chat with its mentor beside it, as on the Topics page.
export function ChatColumns({ teamId, title = "Chat with your mentor", meet, children }: { teamId: string; title?: string; meet?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">{children}</div>
      <Panel title={title} aside={meet} className="lg:sticky lg:top-6">
        <Chat key={teamId} teamId={teamId} />
      </Panel>
    </div>
  );
}
