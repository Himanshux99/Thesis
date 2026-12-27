import { UserRoundCheckIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Shell } from "@/components/shell";
import { CHECK_ROW, Empty, Panel } from "@/components/blocks";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { pageViewer } from "@/modules/auth/page-viewer";
import { listUnteamed } from "@/modules/teams/admin";
import { makeTeams } from "@/modules/teams/random";
import { listDivisions } from "@/modules/workflow/cycle";

// The branch is the department, so the list is already one branch.
export default async function UnteamedPage({ searchParams }: { searchParams: Promise<{ division?: string; random?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const { division, random } = await searchParams;
  const [students, divisions] = await Promise.all([listUnteamed(viewer, division || undefined), listDivisions(viewer)]);
  // The confirm form carries exactly these teams; loading the page again shuffles again.
  const preview = random ? makeTeams(students) : [];
  const label = (s: (typeof students)[number]) => `${s.name} ${s.division ?? ""} ${s.rollNumber ?? ""}`;

  return (
    <Shell viewer={viewer} title="Unteamed students">
      <h2 className="font-semibold">Students without a team: {students.length}</h2>
      <form className="flex max-w-sm flex-wrap items-center gap-2">
        <Label htmlFor="division" className="w-full">Division</Label>
        <NativeSelect id="division" name="division" defaultValue={division ?? ""} className="w-auto flex-1">
          <NativeSelectOption value="">All divisions</NativeSelectOption>
          {divisions.map((d) => (
            <NativeSelectOption key={d.name} value={d.name}>
              {d.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      {!students.length && (
        <Empty icon={UserRoundCheckIcon} title="Everyone is in a team">
          {division ? "No unteamed students in this division. Try all divisions." : "There is nothing to do here."}
        </Empty>
      )}
      {students.length > 0 && (
        <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-2">
          <Panel title="Random teams">
              <p className="text-muted-foreground">Keeps the same division together where numbers allow. Nothing is created until you confirm.</p>
              <Link href={{ query: { division: division ?? "", random: Date.now() } }} className={cn(buttonVariants({ variant: "outline" }))}>
                {preview.length ? "Shuffle again" : "Preview random teams"}
              </Link>
              {preview.length > 0 && (
                <ApiForm
                  key={preview.flat().map((s) => s.id).join()}
                  url="/api/admin/teams"
                  label={`Create ${preview.length} teams`}
                  done="Teams created"
                  confirm="Create these teams? They are locked at once."
                >
                  {preview.map((team, i) => (
                    <div key={i} className="rounded-lg bg-muted p-3 text-sm">
                      <p className="font-medium">Team {i + 1}</p>
                      <p className="break-words">{team.map(label).join(", ")}</p>
                      <input type="hidden" name="teams[]" value={team.map((s) => s.id).join(",")} />
                    </div>
                  ))}
                </ApiForm>
              )}
          </Panel>

          <Panel title="Make a team by hand">
              <ApiForm
                key={students.map((s) => s.id).join()}
                url="/api/admin/teams"
                label="Create team"
                done="Team created"
                confirm="Create this team? It is locked at once."
              >
                <p className="text-sm text-muted-foreground">Choose up to 4. The first one in the list leads.</p>
                {students.map((s) => (
                  <label key={s.id} className={CHECK_ROW}>
                    <input type="checkbox" name="students[]" value={s.id} className="size-4 shrink-0" />
                    <span className="min-w-0 break-words">{label(s)}</span>
                  </label>
                ))}
              </ApiForm>
          </Panel>
        </div>
      )}
    </Shell>
  );
}
