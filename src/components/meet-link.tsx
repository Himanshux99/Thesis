import { VideoIcon } from "lucide-react";
import { LINK } from "@/components/blocks";
import { ApiForm } from "@/components/api-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// A pinned video call. The leader sets it; everyone on the page can join.
export function MeetLink({ url, teamId, number, canSet }: { url?: string | null; teamId: string; number?: number; canSet: boolean }) {
  const id = `meet-${number ?? "team"}`;
  return (
    <>
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className={`${LINK} flex w-fit items-center gap-2`}>
          <VideoIcon className="size-4" aria-hidden="true" />
          Join the meeting
        </a>
      )}
      {canSet && (
        <details>
          <summary className="cursor-pointer py-1 text-sm font-medium">{url ? "Change the meeting link" : "Add a Google Meet link"}</summary>
          <ApiForm key={url} url="/api/teams/meet" label="Save link" done="Meeting link saved">
            <input type="hidden" name="teamId" value={teamId} />
            {number && <input type="hidden" name="number" value={number} />}
            <Label htmlFor={id}>Meeting link (leave blank to remove)</Label>
            <Input id={id} name="url" type="url" placeholder="https://meet.google.com/abc-defg-hij" maxLength={500} defaultValue={url ?? ""} />
          </ApiForm>
        </details>
      )}
    </>
  );
}
