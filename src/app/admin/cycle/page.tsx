import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import { Panel, Status } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getCycle } from "@/modules/allocation";
import type { Viewer } from "@/modules/auth/guard";
import { pageViewer } from "@/modules/auth/page-viewer";
import { markingOf } from "@/modules/reviews/marking";
import { listCycles, listDivisions, listDomains } from "@/modules/workflow/cycle";

export default async function CyclePage() {
  const viewer = await pageViewer("super_admin");
  const cycles = await listCycles(viewer);
  return (
    <Shell viewer={viewer} title="Cycle">
      <Panel title="Project cycles">
          {!cycles.length && <p className="text-muted-foreground">No cycle yet. Start the first one below; students can sign up once it exists.</p>}
          <ul className="flex flex-col divide-y empty:hidden">
            {cycles.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 py-2 font-medium break-words">
                  {c.name} {c.active && <Status tone="done">Current</Status>}
                </span>
                {!c.active && (
                  <>
                    <Link href={`/admin/marks?cycle=${c.id}`} className="ml-auto py-2 underline underline-offset-4">
                      Marks
                    </Link>
                    <ApiForm
                      url="/api/admin/cycles"
                      label="Make current"
                      variant="outline"
                      compact
                      done="Current cycle changed"
                      confirm={`Make ${c.name} current? The current cycle becomes read-only.`}
                    >
                      <input type="hidden" name="activate" value={c.id} />
                    </ApiForm>
                  </>
                )}
              </li>
            ))}
          </ul>
          <ApiForm
            key={cycles.length}
            url="/api/admin/cycles"
            label="Start a new cycle"
            done="New cycle started"
            confirm="Start a new cycle? Current student accounts stay in this one and become read-only. Only new sign-ups join the new cycle."
          >
            <Label htmlFor="name">New cycle name</Label>
            <Input id="name" name="name" placeholder="2027-28" required maxLength={40} />
          </ApiForm>
      </Panel>
      {viewer.scope.cycleId && <Settings viewer={viewer} />}
    </Shell>
  );
}

async function Settings({ viewer }: { viewer: Viewer }) {
  const [cycle, domains, divisions] = await Promise.all([getCycle(viewer), listDomains(viewer), listDivisions(viewer)]);
  const marking = markingOf(cycle);
  const lists = [
    { list: "domain", title: "Domains", items: domains.map((d) => ({ value: d.id, name: d.name })) },
    { list: "division", title: "Divisions", items: divisions.map((d) => ({ value: d.name, name: d.name })) },
  ];
  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-2">
      {lists.map(({ list, title, items }) => (
        <Panel key={list} data-testid={`list-${list}`} title={title}>
            {!items.length && <p className="text-muted-foreground">No {title.toLowerCase()} yet. Students need them, so add the first below.</p>}
            {items.map((item) => (
              <div key={item.value} className="flex items-center justify-between gap-2 border-b pb-2">
                <span className="min-w-0 break-words">{item.name}</span>
                <ApiForm url="/api/admin/lists" label="Remove" variant="ghost" compact done="Removed" confirm={`Remove ${item.name}?`}>
                  <input type="hidden" name="list" value={list} />
                  <input type="hidden" name="action" value="remove" />
                  <input type="hidden" name="value" value={item.value} />
                </ApiForm>
              </div>
            ))}
            <ApiForm key={items.length} url="/api/admin/lists" label={`Add ${list}`} done={`${title.slice(0, -1)} added`}>
              <input type="hidden" name="list" value={list} />
              <input type="hidden" name="action" value="add" />
              <Label htmlFor={`new-${list}`}>New {list}</Label>
              <Input id={`new-${list}`} name="value" required maxLength={100} />
            </ApiForm>
        </Panel>
      ))}

      {(["1", "2"] as const).map((review) => (
        <Panel key={review} title={`Review ${review} marking`}>
            <ApiForm key={JSON.stringify(marking[review])} url="/api/admin/marking" label={`Save Review ${review} marking`} done="Marking saved">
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
  );
}
