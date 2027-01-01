import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { LINK, Panel } from "@/components/blocks";
import { ImportForm } from "@/components/import-form";
import { Shell } from "@/components/shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getCycle } from "@/modules/allocation";
import { pageViewer } from "@/modules/auth/page-viewer";
import { listUsers } from "@/modules/users/admin";
import { isMentor } from "@/modules/users/roles";
import { UserTable } from "./user-table";

const roleText = { student: "Student", mentor: "Mentor", super_admin: "Admin" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; role?: string; batch?: string; division?: string }> }) {
  const viewer = await pageViewer("super_admin");
  const { cycleId } = viewer.scope;
  if (!cycleId) redirect("/admin/cycle");
  const [{ q = "", role = "", batch = cycleId, division = "" }, users, cycle] = await Promise.all([searchParams, listUsers(viewer), getCycle(viewer)]);
  const batchName = new Map(viewer.batches.map((b) => [b.id, b.name]));
  const rows = users.map((u) => {
    // A student is in one batch; a mentor in every batch that can rank them.
    const batchIds = u.role === "student" ? (u.cycleId ? [u.cycleId] : []) : isMentor(u) ? u.published.map((p) => p.cycleId) : [];
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      roleText: roleText[u.role] + (u.role === "super_admin" && u.isMentor ? " and mentor" : ""),
      batchIds,
      pastIds: u.past.map((p) => p.cycleId),
      batches: batchIds.map((id) => batchName.get(id)).join(", "),
      branch: u.branch ?? "",
      division: u.division ?? "",
      rollNumber: u.rollNumber ?? "",
      disabled: !!u.disabledAt,
    };
  });
  const name = batchName.get(cycleId);

  return (
    <Shell viewer={viewer} title="Users">
      {!viewer.readOnly && (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel title={`Import students into ${name}`}>
              <p className="text-sm text-muted-foreground">
                One row per student. Columns: first_name, last_name, email, birth_date (DD-MM-YYYY), branch, division, roll_number.{" "}
                <a href="/students-template.csv" download className={LINK}>
                  Download the template
                </a>
              </p>
              <ImportForm role="student" />
            </Panel>
            <Panel title={`Import mentors into ${name}`}>
              {cycle.allocationStartedAt ? (
                <p className="text-sm text-muted-foreground">Allocation has started in this batch, so its mentors are fixed. Switch to a batch that has not started.</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Columns: first_name, last_name, email, birth_date (DD-MM-YYYY). Teams of this batch can rank these mentors at once. A mentor who already has an
                    account is added without changing it.{" "}
                    <a href="/mentors-template.csv" download className={LINK}>
                      Download the template
                    </a>
                  </p>
                  <ImportForm role="mentor" />
                </>
              )}
            </Panel>
          </div>
          <p className="text-sm text-muted-foreground">
            A new account&apos;s first password is the first two letters of the first name, then of the last name, in capitals, then the day and month of birth: Asha
            Patil, born 21 November, gets ASPA2111. They must change it at first login. Save the file as &ldquo;CSV UTF-8&rdquo;.
          </p>

          <Panel title="Add a mentor">
            {cycle.allocationStartedAt && (
              <p className="text-sm text-muted-foreground">Allocation has started in {name}, so a new mentor gets an account but does not join it.</p>
            )}
            <ApiForm key={users.length} url="/api/admin/users" label="Create mentor" done="Mentor created">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" name="name" placeholder="Full name" required maxLength={100} />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="email">College email</Label>
                  <Input id="email" name="email" placeholder="name@vit.edu.in" type="email" required pattern=".+@vit\.edu\.in" />
                </div>
                <div className="flex min-w-0 flex-col gap-2">
                  <Label htmlFor="password">Temporary password</Label>
                  <Input id="password" name="password" placeholder="At least 8 characters" required minLength={8} maxLength={128} autoComplete="off" />
                </div>
              </div>
            </ApiForm>
          </Panel>
        </>
      )}

      <div className="flex min-w-0 flex-col gap-3">
        <h2 className="text-[17px] font-medium tracking-tight">Everyone</h2>
        <UserTable
          rows={rows}
          batches={viewer.batches}
          roles={Object.entries(roleText)}
          initial={{ q, role, batch, division }}
        />
      </div>
    </Shell>
  );
}
