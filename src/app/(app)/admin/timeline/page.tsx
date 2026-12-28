import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { CHECK_ROW, Panel, Status, type Tone } from "@/components/blocks";
import { Shell } from "@/components/shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { showTime, toInput } from "@/lib/time";
import { cn } from "@/lib/utils";
import { advanceExpired, getCycle } from "@/modules/allocation";
import { adminOverview } from "@/modules/allocation/admin";
import { pageViewer } from "@/modules/auth/page-viewer";
import { listWindows } from "@/modules/workflow";
import { FORM_LABELS, FORMS } from "@/modules/workflow/forms";

const FIELD = "flex min-w-0 flex-col gap-2";

type Step = { name: string; date: Date | null; status?: [string, Tone] };

export default async function TimelinePage() {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const [, saved] = await Promise.all([advanceExpired(viewer.scope), listWindows(viewer)]);
  const [cycle, { mentors }] = await Promise.all([getCycle(viewer), adminOverview(viewer)]);
  const windows = FORMS.map((form) => ({ form, window: saved.find((w) => w.form === form) }));
  const started = cycle.allocationStartedAt;
  const now = new Date();
  const passed = (date: Date | null) => !!date && date <= now;

  const steps: Step[] = [
    { name: "Team formation", date: cycle.formationDeadline },
    { name: "Mentor ranking", date: cycle.rankingDeadline },
    ...cycle.rounds.map((r, i) => ({ name: `Allocation round ${i + 1}`, date: r.deadline })),
    ...windows.map(({ form, window }): Step => {
      const date = window?.deadline ?? null;
      return {
        name: FORM_LABELS[form],
        date,
        status: !window?.open ? ["Closed to students", "neutral"] : passed(date) ? ["Past deadline", "wait"] : ["Open", "done"],
      };
    }),
  ];

  const current = steps.findIndex((s) => s.date && !passed(s.date));

  return (
    <Shell viewer={viewer} title="Forms & timeline">
      <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel title={`Timeline, ${cycle.name}`} aside={<span className="text-sm text-muted-foreground">All times in IST</span>}>
        <ol className="flex flex-col">
          {steps.map(({ name, date, status }, i) => (
            <li key={name} className="relative flex gap-3 pb-4 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden="true" className="absolute top-4 bottom-0 left-[5px] w-px bg-input" />}
              <span
                aria-hidden="true"
                className={cn(
                  "relative mt-1 size-[11px] shrink-0 rounded-full border-2",
                  i === current ? "border-brand bg-brand ring-4 ring-brand-soft" : passed(date) ? "border-[#8a8a8a] bg-[#8a8a8a]" : "border-[#b5b5b5] bg-card",
                )}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <p className="font-medium">{name}</p>
                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                  <span>{date ? `${passed(date) ? "Ended" : "Ends"} ${showTime(date)}` : "No deadline set"}</span>
                  {status && <Status tone={status[1]}>{status[0]}</Status>}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel title="Team formation">
        <ApiForm
          key={`${cycle.formationDeadline?.getTime()}-${cycle.minDomains}`}
          url="/api/admin/cycle-settings"
          label="Save cycle settings"
          done="Cycle settings saved"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={FIELD}>
              <Label htmlFor="formationDeadline">Team formation deadline in IST</Label>
              <Input
                id="formationDeadline"
                name="formationDeadline"
                type="datetime-local"
                defaultValue={cycle.formationDeadline ? toInput(cycle.formationDeadline) : ""}
              />
            </div>
            <div className={FIELD}>
              <Label htmlFor="minDomains">Domains a team must choose</Label>
              <Input id="minDomains" name="minDomains" type="number" min={0} max={10} required defaultValue={cycle.minDomains} />
            </div>
          </div>
        </ApiForm>
      </Panel>
      </div>

      <Panel title="Mentor allocation" aside={started ? <Status tone="done">Allocation started {showTime(started)}</Status> : <Status>Not started</Status>}>
        <ApiForm
          key={JSON.stringify([cycle.rankingDeadline, cycle.mentorCapacity, cycle.mentorsToRank, cycle.rounds.map((r) => r.deadline)])}
          url="/api/admin/settings"
          label="Save settings"
          done="Settings saved"
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className={FIELD}>
                  <Label htmlFor="capacity">Teams per mentor</Label>
                  <NativeSelect id="capacity" name="capacity" defaultValue={String(cycle.mentorCapacity)}>
                    <NativeSelectOption value="3">3</NativeSelectOption>
                    <NativeSelectOption value="4">4</NativeSelectOption>
                  </NativeSelect>
                </div>
                {!started && (
                  <div className={FIELD}>
                    <Label htmlFor="mentorsToRank">Mentors each team ranks</Label>
                    <Input id="mentorsToRank" name="mentorsToRank" type="number" min={1} max={20} required defaultValue={cycle.mentorsToRank} />
                  </div>
                )}
              </div>
              {!started && (
                <div className={FIELD}>
                  <Label htmlFor="rankingDeadline">Mentor ranking deadline in IST (optional)</Label>
                  <Input
                    id="rankingDeadline"
                    name="rankingDeadline"
                    type="datetime-local"
                    defaultValue={cycle.rankingDeadline ? toInput(cycle.rankingDeadline) : ""}
                  />
                </div>
              )}
              {!started && (
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">Published mentors</legend>
                  {!mentors.length && <p className="text-muted-foreground">No mentors yet. Add them under Users.</p>}
                  <div className="grid max-h-64 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
                    {mentors.map((m) => (
                      <label key={m.id} className={CHECK_ROW}>
                        <input type="checkbox" name="mentorIds[]" value={m.id} defaultChecked={m.published} className="size-4 shrink-0" />
                        <span className="min-w-0 break-words">{m.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
            <fieldset className="flex min-w-0 flex-col gap-4">
              <legend className="mb-2 text-sm font-medium">Round deadlines in IST</legend>
              <div className="grid gap-4">
                {Array.from({ length: Math.min(12, Math.max(3, cycle.rounds.length + 1)) }, (_, i) => (
                  <div key={i} className={FIELD}>
                    <Label htmlFor={`round${i}`}>Round {i + 1} ends</Label>
                    <Input
                      id={`round${i}`}
                      name="deadlines[]"
                      type="datetime-local"
                      defaultValue={cycle.rounds[i] ? toInput(cycle.rounds[i].deadline) : ""}
                    />
                  </div>
                ))}
              </div>
              <p className="text-muted-foreground">Leave extra rows blank.</p>
            </fieldset>
          </div>
        </ApiForm>
        <details className="border-t pt-3">
          <summary className="cursor-pointer py-1 font-medium">Withdraw or delete the mentor form</summary>
          <div className="flex flex-col gap-3 pt-2">
            {started && (
              <>
                <p className="text-muted-foreground">
                  Withdraw cancels the requests still waiting. Rankings and accepted matches stay, so you can change the mentors and start again.
                </p>
                <ApiForm
                  url="/api/admin/reset"
                  label="Withdraw form"
                  variant="outline"
                  done="Form withdrawn"
                  confirm="Withdraw the mentor form? Waiting requests are cancelled."
                >
                  <input type="hidden" name="mode" value="withdraw" />
                </ApiForm>
              </>
            )}
            <p className="text-muted-foreground">Delete also removes every ranking and every accepted match in this batch.</p>
            <ApiForm
              url="/api/admin/reset"
              label="Delete form and matches"
              variant="destructive"
              done="Form and matches deleted"
              confirm={`Delete the mentor form for ${cycle.name}? All rankings and ${mentors.reduce((sum, m) => sum + m.taken, 0)} accepted matches are removed. This cannot be undone.`}
            >
              <input type="hidden" name="mode" value="delete" />
            </ApiForm>
          </div>
        </details>
        {!started && (
          <div className="flex flex-col gap-2 border-t pt-3">
            <p className="text-muted-foreground">Save the settings first. Starting closes team rankings and cannot be undone.</p>
            <ApiForm url="/api/admin/start" label="Start allocation" done="Requests sent to mentors" confirm="Start allocation? Team rankings close." />
          </div>
        )}
      </Panel>

      <h2 className="mt-2 text-[15.5px] font-medium">Student forms</h2>
      <div className="grid items-start gap-4 md:gap-6 sm:grid-cols-2">
        {windows.map(({ form, window }) => (
          <Panel
            key={form}
            data-testid={`form-${form}`}
            title={form === "topic" ? "Topic submission" : FORM_LABELS[form]}
            aside={window?.open ? <Status tone="done">Open</Status> : <Status>Closed to students</Status>}
          >
            <ApiForm key={`${window?.open}${window?.deadline?.getTime()}`} url="/api/admin/topic-form" label={`Save ${FORM_LABELS[form].toLowerCase()}`}>
              <input type="hidden" name="form" value={form} />
              <Label htmlFor={`${form}-open`}>{FORM_LABELS[form]}</Label>
              <NativeSelect id={`${form}-open`} name="open" defaultValue={window?.open ? "yes" : "no"}>
                <NativeSelectOption value="no">Stopped</NativeSelectOption>
                <NativeSelectOption value="yes">Started</NativeSelectOption>
              </NativeSelect>
              <Label htmlFor={`${form}-deadline`}>Deadline in IST (optional)</Label>
              <Input id={`${form}-deadline`} name="deadline" type="datetime-local" defaultValue={window?.deadline ? toInput(window.deadline) : ""} />
            </ApiForm>
          </Panel>
        ))}
      </div>
    </Shell>
  );
}
