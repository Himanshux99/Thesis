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
import { Textarea } from "@/components/ui/textarea";
import { getCycle } from "@/modules/allocation";
import type { Viewer } from "@/modules/auth/guard";
import { pageViewer } from "@/modules/auth/page-viewer";
import { markingOf } from "@/modules/reviews/marking";
import { reviewName } from "@/modules/workflow/forms";
import { listCycles, listDivisions, listDomains } from "@/modules/workflow/cycle";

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
      {viewer.scope.cycleId && <Settings viewer={viewer} />}
    </Shell>
  );
}

async function Settings({ viewer }: { viewer: Viewer }) {
  const [cycle, domains, divisions] = await Promise.all([getCycle(viewer), listDomains(viewer), listDivisions(viewer)]);
  const marking = markingOf(cycle);
  const lists = [
    { list: "domain", title: "Domains", items: domains.map((d) => ({ value: d.id, name: d.name, domain: d })) },
    { list: "division", title: "Divisions", items: divisions.map((d) => ({ value: d.name, name: d.name, domain: undefined })) },
  ];
  const listPanel = ({ list, title, items }: (typeof lists)[number]) => (
    <Panel key={list} data-testid={`list-${list}`} title={title}>
          {!items.length && <p className="text-muted-foreground">No {title.toLowerCase()} yet. Students need them, so add the first below.</p>}
          <div className={list === "domain" ? "grid gap-3 empty:hidden sm:grid-cols-2 lg:grid-cols-3" : "flex flex-col divide-y empty:hidden"}>
            {items.map((item) => (
              <div key={item.value} className={list === "domain" ? "flex items-start justify-between gap-2 rounded-xl border bg-white px-4 py-3 shadow-soft" : "flex items-center justify-between gap-2 py-2"}>
                <span className="min-w-0 break-words">
                  <span>{item.name}</span> {item.domain && !item.domain.active && <Status>Inactive</Status>}
                  {item.domain && <span className="block text-xs text-muted-foreground">Chosen by {item.domain._count.teams} teams</span>}
                  {item.domain && <Manage id={item.value} name={item.name} active={item.domain.active} />}
                </span>
                <ApiForm url="/api/admin/lists" label="Remove" variant="ghost" compact done="Removed" confirm={`Remove ${item.name}?`}>
                  <input type="hidden" name="list" value={list} />
                  <input type="hidden" name="action" value="remove" />
                  <input type="hidden" name="value" value={item.value} />
                </ApiForm>
              </div>
            ))}
          </div>
          <ApiForm key={items.length} url="/api/admin/lists" label={`Add ${list}`} done={`${title.slice(0, -1)} added`} className="max-w-sm">
            <input type="hidden" name="list" value={list} />
            <input type="hidden" name="action" value="add" />
            <Label htmlFor={`new-${list}`}>New {list}</Label>
            <Input id={`new-${list}`} name="value" required maxLength={100} />
          </ApiForm>
      </Panel>
  );
  return (
    <>
      {listPanel(lists[0])}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {listPanel(lists[1])}
        {(["1", "2", "3"] as const).map((review) => (
          <Panel key={review} title={`${reviewName(Number(review))} marking`}>
              <ApiForm key={JSON.stringify(marking[review])} url="/api/admin/marking" label={`Save ${reviewName(Number(review))} marking`} done="Marking saved">
                <input type="hidden" name="review" value={review} />
                <Label htmlFor={`marking-${review}`}>One per line, as Name: maximum</Label>
                <Textarea
                  id={`marking-${review}`}
                  name="categories"
                  required
                  maxLength={1000}
                  defaultValue={marking[review].map((c) => `${c.name}: ${c.max}`).join("\n")}
                />
              </ApiForm>
          </Panel>
        ))}
      </div>
    </>
  );
}

function Manage({ id, name, active }: { id: string; name: string; active: boolean }) {
  const hidden = (action: string) => (
    <>
      <input type="hidden" name="list" value="domain" />
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="value" value={id} />
    </>
  );
  return (
    <details>
      <summary className="cursor-pointer py-1 text-sm font-medium">Edit</summary>
      <div className="flex flex-col gap-2">
        <ApiForm key={name} url="/api/admin/lists" label="Rename" variant="outline" compact done="Renamed">
          {hidden("rename")}
          <Input name="name" aria-label={`New name for ${name}`} defaultValue={name} required maxLength={100} />
        </ApiForm>
        <ApiForm key={String(active)} url="/api/admin/lists" label={active ? "Deactivate" : "Activate"} variant="outline" compact done="Saved">
          {hidden(active ? "deactivate" : "activate")}
        </ApiForm>
      </div>
    </details>
  );
}
