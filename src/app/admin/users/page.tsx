import { SearchXIcon } from "lucide-react";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { CHECK_ROW, Empty, Initials, Panel, Status } from "@/components/blocks";
import { DetailsFields } from "@/components/details-fields";
import { Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageViewer } from "@/modules/auth/page-viewer";
import { listUsers } from "@/modules/users/admin";
import { isMentor } from "@/modules/users/roles";
import { listDivisions, listDomains } from "@/modules/workflow/cycle";

const roleText = { student: "Student", mentor: "Mentor", super_admin: "Admin" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const q = (await searchParams).q?.trim() ?? "";
  const [users, domains, divisions] = await Promise.all([listUsers(viewer), listDomains(viewer), listDivisions(viewer)]);
  const needle = q.toLowerCase();
  const shown = users.filter((u) => `${u.name} ${u.email} ${u.rollNumber ?? ""} ${roleText[u.role]}`.toLowerCase().includes(needle));
  return (
    <Shell viewer={viewer} title="Users">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel title="Add a mentor">
          <ApiForm key={users.length} url="/api/admin/users" label="Create mentor" done="Mentor created">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" required maxLength={100} />
            <Label htmlFor="email">College email</Label>
            <Input id="email" name="email" type="email" required pattern=".+@vit\.edu\.in" />
            <Label htmlFor="password">Temporary password</Label>
            <Input id="password" name="password" required minLength={8} maxLength={128} autoComplete="off" />
          </ApiForm>
        </Panel>

        <div className="flex min-w-0 flex-col gap-3">
          <form role="search" className="flex gap-2">
            <Input name="q" type="search" defaultValue={q} aria-label="Find people" placeholder="Name, email, roll number or role" />
            <Button type="submit" variant="outline">
              Find
            </Button>
          </form>
          <p className="text-sm text-muted-foreground">
            {shown.length} of {users.length} people
          </p>
          {!shown.length && (
            <Empty icon={SearchXIcon} title="Nobody matches">
              Try part of a name, email or roll number.
            </Empty>
          )}
          <ul className="divide-y rounded-xl bg-card ring-1 ring-foreground/10 empty:hidden">
            {shown.map((user) => (
              <li key={user.id} data-testid={`user-${user.email}`} className="flex gap-3 p-4">
                <Initials name={user.name} />
                <div className="min-w-0 flex-1 text-sm break-words">
                  <p className="font-medium">
                    {user.name} <Status>{roleText[user.role] + (user.isMentor ? " and mentor" : "")}</Status>{" "}
                    {user.disabledAt && <Status tone="bad">Disabled</Status>}
                  </p>
                  <p className="text-muted-foreground">
                    {user.email}
                    {user.division && `, division ${user.division}`}
                    {user.rollNumber && `, ${user.rollNumber}`}
                  </p>
                  {isMentor(user) && user.expertise.length > 0 && (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {user.expertise.map((d) => (
                        <Status key={d.id}>{d.name}</Status>
                      ))}
                    </p>
                  )}
                  <details>
                    <summary className="cursor-pointer py-2 font-medium">Manage</summary>
                    <div className="flex flex-col gap-3">
                      <ApiForm url={`/api/admin/users/${user.id}`} label="Set password" variant="outline" done="Password set">
                        <input type="hidden" name="action" value="password" />
                        <Label htmlFor={`password-${user.id}`}>New password for {user.name}</Label>
                        <Input id={`password-${user.id}`} name="password" required minLength={8} maxLength={128} autoComplete="off" />
                      </ApiForm>
                      {user.role === "student" && user.cycleId === viewer.scope.cycleId && (
                        <ApiForm
                          key={`${user.division} ${user.rollNumber}`}
                          url={`/api/admin/users/${user.id}`}
                          label="Save details"
                          variant="outline"
                          done="Details saved"
                        >
                          <input type="hidden" name="action" value="details" />
                          <DetailsFields id={user.id} divisions={divisions} division={user.division} rollNumber={user.rollNumber} />
                        </ApiForm>
                      )}
                      {isMentor(user) && domains.length > 0 && (
                        <ApiForm
                          key={user.expertise.map((d) => d.id).join()}
                          url={`/api/admin/users/${user.id}`}
                          label="Save expertise"
                          variant="outline"
                          done="Expertise saved"
                        >
                          <input type="hidden" name="action" value="expertise" />
                          <fieldset className="flex flex-col gap-2">
                            <legend className="mb-2 font-medium">Domains of expertise</legend>
                            {domains.filter((d) => d.active || user.expertise.some((e) => e.id === d.id)).map((d) => (
                              <label key={d.id} className={CHECK_ROW}>
                                <input
                                  type="checkbox"
                                  name="domainIds[]"
                                  value={d.id}
                                  defaultChecked={user.expertise.some((e) => e.id === d.id)}
                                  className="size-4 shrink-0"
                                />
                                {d.name}
                              </label>
                            ))}
                          </fieldset>
                        </ApiForm>
                      )}
                      {user.role === "super_admin" && (
                        <ApiForm url={`/api/admin/users/${user.id}`} label={user.isMentor ? "Stop mentoring" : "Also a mentor"} variant="outline" compact>
                          <input type="hidden" name="action" value={user.isMentor ? "removeMentor" : "addMentor"} />
                        </ApiForm>
                      )}
                      {user.id !== viewer.user.id && (
                        <ApiForm
                          url={`/api/admin/users/${user.id}`}
                          label={user.disabledAt ? "Enable" : "Disable"}
                          variant={user.disabledAt ? "outline" : "destructive"}
                          compact
                          done={user.disabledAt ? "Account enabled" : "Account disabled"}
                          confirm={`${user.disabledAt ? "Enable" : "Disable"} ${user.name}?`}
                        >
                          <input type="hidden" name="action" value={user.disabledAt ? "enable" : "disable"} />
                        </ApiForm>
                      )}
                    </div>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Shell>
  );
}
