import { notFound, redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { CHECK_ROW, Panel, Status } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageViewer } from "@/modules/auth/page-viewer";
import { getUser } from "@/modules/users/admin";
import { isMentor } from "@/modules/users/roles";
import { listDomains } from "@/modules/workflow/cycle";
import { divisionsOf } from "@/modules/workflow/divisions";
import { AccountForm } from "./account-form";

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await pageViewer("super_admin");
  const { cycleId } = viewer.scope;
  if (!cycleId) redirect("/admin/cycle");
  const { id } = await params;
  const [found, domains] = await Promise.all([getUser(viewer, id), listDomains(viewer)]);
  if (!found) notFound();
  const { user, batches } = found;
  const url = `/api/admin/users/${user.id}`;
  const self = user.id === viewer.user.id;
  const open = batches.filter((b) => b.active);
  const published = new Set(user.published.map((p) => p.cycleId));
  const expertise = new Set(user.expertise.map((d) => d.id));
  const batchName = batches.find((b) => b.id === cycleId)?.name;

  return (
    <Shell viewer={viewer} title={user.name} back={{ href: "/admin/users", label: "Users" }} subtitle={user.disabledAt ? <Status tone="bad">Disabled</Status> : user.email}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Account">
          <AccountForm
            // Remounted once saved, so it starts again from what was saved.
            key={[user.name, user.email, user.role, user.cycleId, user.branch, user.division, user.rollNumber].join("|")}
            person={user}
            batches={batches.filter((b) => b.active || b.id === user.cycleId).map((b) => ({ id: b.id, name: b.name, divisions: divisionsOf(b) }))}
            current={cycleId}
            self={self}
          />
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          {isMentor(user) && (
            <Panel title="Batches that can rank this mentor">
              <ApiForm key={[...published].join()} url={url} label="Save batches" variant="outline" done="Batches saved">
                <input type="hidden" name="action" value="batches" />
                <fieldset className="flex flex-col gap-2">
                  <legend className="sr-only">Batches</legend>
                  {open.map((b) => (
                    <label key={b.id} className={CHECK_ROW}>
                      <input type="checkbox" name="cycleIds[]" value={b.id} defaultChecked={published.has(b.id)} disabled={!!b.allocationStartedAt} className="size-4 shrink-0" />
                      <span className="min-w-0 break-words">
                        {b.name}
                        {b.allocationStartedAt && " (allocation started, fixed)"}
                      </span>
                      {/* A disabled box sends nothing, which would read as removing them. */}
                      {b.allocationStartedAt && published.has(b.id) && <input type="hidden" name="cycleIds[]" value={b.id} />}
                    </label>
                  ))}
                </fieldset>
              </ApiForm>
            </Panel>
          )}

          {isMentor(user) && domains.length > 0 && (
            <Panel title={`Expertise in ${batchName}`}>
              <ApiForm key={user.expertise.map((d) => d.id).join()} url={url} label="Save expertise" variant="outline" done="Expertise saved">
                <input type="hidden" name="action" value="expertise" />
                <fieldset className="flex flex-col gap-2">
                  <legend className="sr-only">Domains of expertise</legend>
                  {domains
                    .filter((d) => d.active || expertise.has(d.id))
                    .map((d) => (
                      <label key={d.id} className={CHECK_ROW}>
                        <input type="checkbox" name="domainIds[]" value={d.id} defaultChecked={expertise.has(d.id)} className="size-4 shrink-0" />
                        {d.name}
                      </label>
                    ))}
                </fieldset>
              </ApiForm>
            </Panel>
          )}

          <Panel title="Access">
            <ApiForm url={url} label="Set password" variant="outline" done="Password set">
              <input type="hidden" name="action" value="password" />
              <Label htmlFor="password">New password for {user.name}</Label>
              <Input id="password" name="password" placeholder="At least 8 characters" required minLength={8} maxLength={128} autoComplete="off" />
            </ApiForm>
            {user.role === "super_admin" && (
              <ApiForm url={url} label={user.isMentor ? "Stop mentoring" : "Also a mentor"} variant="outline" compact>
                <input type="hidden" name="action" value={user.isMentor ? "removeMentor" : "addMentor"} />
              </ApiForm>
            )}
            {!self && (
              <ApiForm
                url={url}
                label={user.disabledAt ? "Enable" : "Disable"}
                variant={user.disabledAt ? "outline" : "destructive"}
                compact
                done={user.disabledAt ? "Account enabled" : "Account disabled"}
                confirm={`${user.disabledAt ? "Enable" : "Disable"} ${user.name}?`}
              >
                <input type="hidden" name="action" value={user.disabledAt ? "enable" : "disable"} />
              </ApiForm>
            )}
            {!self && (
              <ApiForm
                url={url}
                label="Delete account"
                variant="danger"
                compact
                done="Account deleted"
                goTo="/admin/users"
                confirm={`Permanently delete ${user.name}? This cannot be undone. Their messages, topic history, review entries and marks are erased, a mentor is removed from every team in all batches, and a team with no other member is deleted with its files and marks. Disable keeps all of this.`}
              >
                <input type="hidden" name="action" value="delete" />
              </ApiForm>
            )}
          </Panel>
        </div>
      </div>
    </Shell>
  );
}
