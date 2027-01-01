import { ApiForm } from "@/components/api-form";
import { Panel, Status } from "@/components/blocks";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Viewer } from "@/modules/auth/guard";
import { listDomains } from "@/modules/workflow/cycle";

export async function Domains({ viewer }: { viewer: Viewer }) {
  const domains = await listDomains(viewer);
  return (
      <Panel data-testid="list-domain" title="Domains" className="lg:col-span-2">
        {!domains.length && <p className="text-muted-foreground">No domains yet. Students need them, so add the first below.</p>}
        <div className="grid gap-3 empty:hidden sm:grid-cols-2 lg:grid-cols-3">
          {domains.map((d) => (
            <div key={d.id} className="flex items-start justify-between gap-2 rounded-xl border bg-white px-4 py-3 shadow-soft">
              <span className="min-w-0 break-words">
                <span>{d.name}</span> {!d.active && <Status>Inactive</Status>}
                <span className="block text-xs text-muted-foreground">Chosen by {d._count.teams} teams</span>
                <Manage id={d.id} name={d.name} active={d.active} />
              </span>
              <ApiForm url="/api/admin/lists" label="Remove" variant="danger" compact icon done="Removed" confirm={`Remove ${d.name}?`}>
                <input type="hidden" name="list" value="domain" />
                <input type="hidden" name="action" value="remove" />
                <input type="hidden" name="value" value={d.id} />
              </ApiForm>
            </div>
          ))}
        </div>
        <ApiForm key={domains.length} url="/api/admin/lists" label="Add domain" done="Added" className="max-w-sm">
          <input type="hidden" name="list" value="domain" />
          <input type="hidden" name="action" value="add" />
          <Label htmlFor="new-domain">New domains (separate several with commas)</Label>
          <Input id="new-domain" name="value" required placeholder="For example: Web, Machine learning, IoT" maxLength={1000} />
        </ApiForm>
      </Panel>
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
          <Input name="name" placeholder="Domain name" aria-label={`New name for ${name}`} defaultValue={name} required maxLength={100} />
        </ApiForm>
        <ApiForm key={String(active)} url="/api/admin/lists" label={active ? "Deactivate" : "Activate"} variant="outline" compact done="Saved">
          {hidden(active ? "deactivate" : "activate")}
        </ApiForm>
      </div>
    </details>
  );
}
