import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { CHECK_ROW, Empty, Initials, Panel, Status, SURFACE } from "@/components/blocks";
import { DetailsFields } from "@/components/details-fields";
import { Shell } from "@/components/shell";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { SearchIcon } from "@/components/icons/search";
import { Matches, MatchCount, SearchInput, SearchProvider } from "@/components/live-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageViewer } from "@/modules/auth/page-viewer";
import { listUsers } from "@/modules/users/admin";
import { isMentor } from "@/modules/users/roles";
import { classOf } from "@/modules/workflow/divisions";
import { getDivisions, listDomains } from "@/modules/workflow/cycle";

const roleText = { student: "Student", mentor: "Mentor", super_admin: "Admin" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const q = (await searchParams).q ?? "";
  const [users, domains, divisions] = await Promise.all([listUsers(viewer), listDomains(viewer), getDivisions(viewer)]);
  const found = (u: (typeof users)[number]) => `${u.name} ${u.email} ${u.rollNumber ?? ""} ${roleText[u.role]}`;
  const rows = users.map((user) => ({
    key: user.id,
    text: found(user),
    node: (
      <div data-testid={`user-${user.email}`} className="flex gap-3 p-4">
                <Initials name={user.name} />
                <div className="min-w-0 flex-1 text-sm break-words">
                  <p className="font-medium">
                    {user.name} <Status tone={user.role === "mentor" ? "accent" : user.role === "super_admin" ? "done" : "neutral"}>{roleText[user.role] + (user.isMentor ? " and mentor" : "")}</Status>{" "}
                    {user.disabledAt && <Status tone="bad">Disabled</Status>}
                  </p>
                  <p className="text-muted-foreground">
                    {user.email}
                    {user.division && `, ${classOf(user)}`}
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
                    <div className="flex max-w-md flex-col gap-3">
                      <ApiForm
                        key={`${user.name} ${user.email}`}
                        url={`/api/admin/users/${user.id}`}
                        label="Save profile"
                        variant="outline"
                        done="Profile saved"
                      >
                        <input type="hidden" name="action" value="profile" />
                        <Label htmlFor={`name-${user.id}`}>Name for {user.name}</Label>
                        <Input id={`name-${user.id}`} name="name" defaultValue={user.name} required maxLength={100} />
                        <Label htmlFor={`email-${user.id}`}>Email for {user.name}</Label>
                        <Input id={`email-${user.id}`} name="email" type="email" defaultValue={user.email} required pattern=".+@vit\.edu\.in" />
                      </ApiForm>
                      <ApiForm url={`/api/admin/users/${user.id}`} label="Set password" variant="outline" done="Password set">
                        <input type="hidden" name="action" value="password" />
                        <Label htmlFor={`password-${user.id}`}>New password for {user.name}</Label>
                        <Input id={`password-${user.id}`} name="password" required minLength={8} maxLength={128} autoComplete="off" />
                      </ApiForm>
                      {user.role === "student" && user.cycleId === viewer.scope.cycleId && (
                        <ApiForm
                          key={`${classOf(user)} ${user.rollNumber}`}
                          url={`/api/admin/users/${user.id}`}
                          label="Save details"
                          variant="outline"
                          done="Details saved"
                        >
                          <input type="hidden" name="action" value="details" />
                          <DetailsFields id={user.id} table={divisions} branch={user.branch} division={user.division} rollNumber={user.rollNumber} />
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
                      {user.id !== viewer.user.id && (
                        <ApiForm
                          url={`/api/admin/users/${user.id}`}
                          label="Delete account"
                          variant="danger"
                          compact
                          done="Account deleted"
                          confirm={`Permanently delete ${user.name}? This cannot be undone. Their messages, topic history, review entries and marks are erased, a mentor is removed from every team in all batches, and a team with no other member is deleted with its files and marks. Disable keeps all of this.`}
                        >
                          <input type="hidden" name="action" value="delete" />
                        </ApiForm>
                      )}
                    </div>
                  </details>
                </div>
              </div>
    ),
  }));

  return (
    <Shell viewer={viewer} title="Users">
      <Panel title="Add a mentor">
          <ApiForm key={users.length} url="/api/admin/users" label="Create mentor" done="Mentor created">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" name="name" required maxLength={100} />
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="email">College email</Label>
                <Input id="email" name="email" type="email" required pattern=".+@vit\.edu\.in" />
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="password">Temporary password</Label>
                <Input id="password" name="password" required minLength={8} maxLength={128} autoComplete="off" />
              </div>
            </div>
          </ApiForm>
        </Panel>

        <div className="flex min-w-0 flex-col gap-3">
          <SearchProvider initial={q}>
          <SearchInput aria-label="Find people" placeholder="Name, email, roll number or role" />
          <MatchCount noun="people" items={rows} />
          <Matches
            items={rows}
            className={`divide-y ${SURFACE}`}
            empty={
              <Empty icon={SearchIcon} title="Nobody matches">
                Try part of a name, email or roll number.
              </Empty>
            }
          />
          </SearchProvider>
        </div>
    </Shell>
  );
}
