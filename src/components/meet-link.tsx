"use client";

// Client on purpose: from a server component, `render={<Button />}` arrives with empty children and the label vanishes.
import { PencilIcon, VideoIcon } from "lucide-react";
import { LINK } from "@/components/blocks";
import { ApiForm } from "@/components/api-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// A pinned video call. The leader or the mentor sets it; everyone on the page can join.
export function MeetLink({ url, teamId, number, canSet }: { url?: string | null; teamId: string; number?: number; canSet: boolean }) {
  const id = `meet-${number ?? "team"}`;
  const action = url ? "Change the meeting link" : "Add a Google Meet link";
  if (!url && !canSet) return null;
  return (
    <div className="ml-auto flex items-center gap-2">
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className={`${LINK} flex w-fit items-center gap-2 text-sm`}>
          <VideoIcon className="size-4" aria-hidden="true" />
          Join Google Meet
        </a>
      )}
      {canSet && (
        // A popover floats over the chat, so opening it moves nothing.
        <Popover>
          <PopoverTrigger aria-label={url ? action : undefined} title={action} render={<Button variant={url ? "ghost" : "outline"} size="sm" className={url ? "size-9 rounded-full p-0" : "rounded-full px-3"} />}>
            {url ? <PencilIcon aria-hidden="true" /> : "Add Google Meet"}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-4">
            <a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" className={`${LINK} mb-3 flex w-fit items-center gap-2`}>
              <VideoIcon className="size-4" aria-hidden="true" />
              Create a new meeting
            </a>
            <p className="mb-3 text-xs text-muted-foreground">It opens in a new tab. Copy its link and paste it below.</p>
            <ApiForm key={url} url="/api/teams/meet" label="Save link" done="Meeting link saved">
              <input type="hidden" name="teamId" value={teamId} />
              {number && <input type="hidden" name="number" value={number} />}
              <Label htmlFor={id}>Google Meet link</Label>
              <Input id={id} name="url" type="url" placeholder="https://meet.google.com/abc-defg-hij" maxLength={500} defaultValue={url ?? ""} />
              {url && <p className="text-xs text-muted-foreground">Clear the box and save to remove the link.</p>}
            </ApiForm>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
