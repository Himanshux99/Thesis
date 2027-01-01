import { UserPlusIcon } from "@/components/icons/user-plus";
import { ShuffleIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { Shell } from "@/components/shell";
import { CHECK_ROW, Empty, Panel } from "@/components/blocks";
import { UserRoundCheckIcon } from "@/components/icons/user-round-check";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pageViewer } from "@/modules/auth/page-viewer";
import { listUnteamed } from "@/modules/teams/admin";
import { makeTeams } from "@/modules/teams/random";
import { getDivisions } from "@/modules/workflow/cycle";
import { classOf } from "@/modules/workflow/divisions";
import { DivisionFilter } from "./division-filter";

export default async function UnteamedPage({ searchParams }: { searchParams: Promise<{ division?: string; random?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const { division, random } = await searchParams;
  const [students, divisions] = await Promise.all([listUnteamed(viewer, division || undefined), getDivisions(viewer)]);
  // The confirm form carries exactly these teams; loading the page again shuffles again.
  const preview = random ? makeTeams(students) : [];
  const label = (s: (typeof students)[number]) => `${s.name} ${classOf(s)} ${s.rollNumber ?? ""}`;

  return (
    <Shell viewer={viewer} title="Unteamed students" subtitle={`Students without a team: ${students.length}`}>
      <DivisionFilter value={division ?? ""} divisions={Object.entries(divisions).flatMap(([branch, list]) => list.map((division) => classOf({ branch, division })))} />

      {!students.length && (
        <Empty icon={UserRoundCheckIcon} title="Everyone is in a team">
          {division ? "No unteamed students in this division. Try all divisions." : "There is nothing to do here."}
        </Empty>
      )}
      {students.length > 0 && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="Random teams">
              <p className="text-muted-foreground">Keeps the same division together where numbers allow. Nothing is created until you confirm.</p>
              <Link href={{ query: { division: division ?? "", random: Date.now() } }} className={cn(buttonVariants({ variant: "outline" }), "sm:self-start")}>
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
                  <div className="grid gap-3 sm:grid-cols-2">
                    {preview.map((team, i) => (
                      <div key={i} className="rounded-lg bg-muted p-3 text-sm">
                        <p className="font-medium">Team {i + 1}</p>
                        <p className="break-words">{team.map(label).join(", ")}</p>
                        <input type="hidden" name="teams[]" value={team.map((s) => s.id).join(",")} />
                      </div>
                    ))}
                  </div>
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
                <div className="grid max-h-96 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
                  {students.map((s) => (
                    <label key={s.id} className={CHECK_ROW}>
                      <input type="checkbox" name="students[]" value={s.id} className="size-4 shrink-0" />
                      <span className="min-w-0 break-words">{label(s)}</span>
                    </label>
                  ))}
                </div>
              </ApiForm>
          </Panel>
        </div>
      )}
    </Shell>
  );
}
