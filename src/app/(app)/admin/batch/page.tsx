import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { BatchSwitcher } from "@/components/batch-switcher";
import { Panel } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { getCycle } from "@/modules/allocation";
import { pageViewer } from "@/modules/auth/page-viewer";
import { markingOf } from "@/modules/reviews/marking";
import { getDivisions } from "@/modules/workflow/cycle";
import { reviewName } from "@/modules/workflow/forms";
import { DivisionTable } from "./division-table";
import { Domains } from "./domains";
import { MarkingFields } from "./marking-fields";

// Everything that belongs to one batch: the one named at the top.
export default async function BatchSetupPage() {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const [cycle, divisions] = await Promise.all([getCycle(viewer), getDivisions(viewer)]);
  const marking = markingOf(cycle);
  return (
    <Shell viewer={viewer} title={`Batch setup: ${cycle.name}`} subtitle="Everything saved here applies to this batch only.">
      <div className="flex max-w-sm rounded-xl border-2 border-brand bg-white p-3">
        <BatchSwitcher id="setup-batch" label="You are setting up" batches={viewer.batches} value={viewer.scope.cycleId} />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel data-testid="list-division" title={`Branches and divisions of ${cycle.name}`}>
          <p className="text-muted-foreground">Add each branch, then tick its divisions. Students need them to sign up.</p>
          <ApiForm key={JSON.stringify(divisions)} url="/api/admin/divisions" label="Save divisions" done="Divisions saved">
            <DivisionTable initial={divisions} />
          </ApiForm>
        </Panel>
        <Domains viewer={viewer} />
        {(["1", "2", "3"] as const).map((review) => (
          <Panel key={review} title={`${reviewName(Number(review))} marking`}>
            <ApiForm key={JSON.stringify(marking[review])} url="/api/admin/marking" label={`Save ${reviewName(Number(review))} marking`} done="Marking saved">
              <input type="hidden" name="review" value={review} />
              <MarkingFields initial={marking[review]} />
            </ApiForm>
          </Panel>
        ))}
      </div>
    </Shell>
  );
}
