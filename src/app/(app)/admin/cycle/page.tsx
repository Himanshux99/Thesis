import { UsersIcon } from "@/components/icons/users";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { CalendarCogIcon } from "@/components/icons/calendar-cog";
import { ArrowUpIcon, TagsIcon } from "lucide-react";
import { ApiForm } from "@/components/api-form";
import { Panel, Status } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { pageViewer } from "@/modules/auth/page-viewer";
import { SetUpBatch } from "./set-up-batch";
import { listCycles } from "@/modules/workflow/cycle";

export default async function CyclePage() {
  const viewer = await pageViewer("super_admin");
  const cycles = await listCycles(viewer);
  const open = cycles.filter((c) => c.active);
  const pick = (name: string, label: string, options: typeof cycles) => (
    <>
      <Label htmlFor={name}>{label}</Label>
      <NativeSelect id={name} name={name} required defaultValue="">
        <NativeSelectOption value="" disabled>
          Choose a batch
        </NativeSelectOption>
        {options.map((c) => (
          <NativeSelectOption key={c.id} value={c.id}>
            {c.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </>
  );
  return (
    <Shell viewer={viewer} title="Batches">
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:*:only:col-span-2">
      <Panel title="Batches">
        {!cycles.length && <p className="text-muted-foreground">No batch yet. Add the first one below; students can sign up once it exists.</p>}
        <ul className="flex flex-col divide-y empty:hidden">
          {cycles.map((c) => (
            <li key={c.id} data-testid={`batch-${c.name}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0 font-medium break-words">
                {c.name} <Status tone={c.active ? "done" : "neutral"}>{c.active ? "Open" : "Closed"}</Status>
              </span>
              <span className="flex items-center gap-2">
              <SetUpBatch id={c.id} name={c.name} />
              <ApiForm
                key={String(c.active)}
                url="/api/admin/cycles"
                label={c.active ? "Close" : "Reopen"}
                variant="outline"
                compact
                done={c.active ? "Batch closed" : "Batch reopened"}
                confirm={c.active ? `Close ${c.name}? Everyone can still read it, but nobody can change it.` : `Reopen ${c.name}?`}
              >
                <input type="hidden" name={c.active ? "close" : "reopen"} value={c.id} />
              </ApiForm>
              </span>
            </li>
          ))}
        </ul>
        <ApiForm key={cycles.length} url="/api/admin/cycles" label="Add batch" done="Batch added">
          <Label htmlFor="name">New batch name</Label>
          <Input id="name" name="name" placeholder="Third year 2027-28" required maxLength={40} />
        </ApiForm>
      </Panel>
      {cycles.length > 1 && open.length > 0 && (
        <Panel title="Promote students">
          <p className="text-muted-foreground">
            Moves every student of one batch into another, with the same login, and closes the first. Old teams, topics and marks are kept. They form new
            teams in the new batch.
          </p>
          <ApiForm
            key={cycles.map((c) => c.id + c.active).join()}
            url="/api/admin/cycles"
            label="Promote"
            done="Students promoted"
            confirm="Promote these students? The batch they leave is closed."
          >
            {pick("from", "Promote everyone from", cycles)}
            {pick("to", "Into", open)}
          </ApiForm>
        </Panel>
      )}
      </div>
    </Shell>
  );
}
