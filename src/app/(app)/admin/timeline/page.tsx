import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { CalendarDaysIcon } from "@/components/icons/calendar-days";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { DateTimePicker } from "@/components/date-time-picker";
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
import { PublishedMentors } from "./published-mentors";

const FIELD = "flex min-w-0 flex-col gap-2";

// One part of a long settings panel: a heading, then its controls.
function Section({ title, help, children }: { title: string; help: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 border-t py-4">
      <div>
        <h3 className="font-medium">{title}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{help}</p>
      </div>
      {children}
    </section>
  );
}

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
  // The start time of a form still waiting to open.
  const waiting = (window?: (typeof saved)[number]) => (window?.open && window.startsAt && window.startsAt > now ? window.startsAt : null);

  const steps: Step[] = [
    { name: "Team formation", date: cycle.formationDeadline },
    { name: "Mentor ranking", date: cycle.rankingDeadline },
    ...cycle.rounds.map((r, i) => ({ name: `Allocation round ${i + 1}`, date: r.deadline })),
    ...windows.map(({ form, window }): Step => {
      const date = window?.deadline ?? null;
      const opens = waiting(window);
      return {
        name: FORM_LABELS[form],
        date,
        status: opens ? [`Opens ${showTime(opens)}`, "accent"] : !window?.open ? ["Closed to students", "neutral"] : passed(date) ? ["Past deadline", "wait"] : ["Open", "done"],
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
            <DateTimePicker id="formationDeadline" name="formationDeadline" label="Team formation deadline in IST" defaultValue={cycle.formationDeadline ? toInput(cycle.formationDeadline) : ""} />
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
          <div className="flex min-w-0 flex-col border-b">
            <Section title="Matching rules" help={started ? "Allocation has started, so only the limit can change." : "How many teams a mentor takes, and how teams rank mentors."}>
              <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
                <div className={cn(FIELD, "w-full sm:w-64")}>
                  <Label htmlFor="capacity">Teams per mentor</Label>
                  <NativeSelect id="capacity" name="capacity" defaultValue={String(cycle.mentorCapacity)}>
                    <NativeSelectOption value="3">3</NativeSelectOption>
                    <NativeSelectOption value="4">4</NativeSelectOption>
                  </NativeSelect>
                </div>
                {!started && (
                  <>
                    <div className={cn(FIELD, "w-full sm:w-64")}>
                      <Label htmlFor="mentorsToRank">Mentors each team ranks</Label>
                      <Input id="mentorsToRank" name="mentorsToRank" type="number" min={1} max={20} required defaultValue={cycle.mentorsToRank} />
                    </div>
                    <DateTimePicker id="rankingDeadline" name="rankingDeadline" label="Mentor ranking deadline in IST (optional)" defaultValue={cycle.rankingDeadline ? toInput(cycle.rankingDeadline) : ""} />
                  </>
                )}
              </div>
            </Section>
            <Section title="Round deadlines" help="Each round ends at its deadline, in IST. Leave extra rounds blank.">
              <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: Math.min(12, Math.max(3, cycle.rounds.length + 1)) }, (_, i) => (
                  <li key={i} className="rounded-lg border bg-white px-4 py-3">
                    <DateTimePicker id={`round${i}`} name="deadlines[]" label={`Round ${i + 1} ends`} defaultValue={cycle.rounds[i] ? toInput(cycle.rounds[i].deadline) : ""} />
                  </li>
                ))}
              </ol>
            </Section>
            {!started && (
              <Section title="Published mentors" help="Teams can rank only the mentors ticked here.">
                <PublishedMentors mentors={mentors} />
              </Section>
            )}
          </div>
        </ApiForm>
        {started && cycle.rounds.some((r) => !passed(r.deadline)) && (
          <Section title="End allocation" help="Students see their mentors when the last round ends.">
            <div className="flex flex-col items-start gap-3">
              <p className="max-w-prose text-muted-foreground">Ending now cancels the requests still waiting and shows students their mentors straight away.</p>
              <ApiForm url="/api/admin/reset" label="End allocation" done="Allocation ended" confirm="End allocation now? Waiting requests are cancelled and students see their mentors.">
                <input type="hidden" name="mode" value="end" />
              </ApiForm>
            </div>
          </Section>
        )}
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
              variant="danger"
              done="Form and matches deleted"
              confirm={`Delete the mentor form for ${cycle.name}? All rankings and ${mentors.reduce((sum, m) => sum + m.taken, 0)} accepted matches are removed. This cannot be undone.`}
            >
              <input type="hidden" name="mode" value="delete" />
            </ApiForm>
          </div>
        </details>
        {!started && (
          <Section title="Start allocation" help="Save the settings first.">
            <div className="flex flex-col items-start gap-3">
              <p className="max-w-prose text-muted-foreground">Starting sends the first requests, closes team rankings and cannot be undone.</p>
              <ApiForm url="/api/admin/start" label="Start allocation" done="Requests sent to mentors" confirm="Start allocation? Team rankings close." />
            </div>
          </Section>
        )}
      </Panel>

      <h2 className="mt-2 text-[15.5px] font-medium">Student forms</h2>
      <div className="grid items-start gap-4 md:gap-6 sm:grid-cols-2">
        {windows.map(({ form, window }) => (
          <Panel
            key={form}
            data-testid={`form-${form}`}
            title={form === "topic" ? "Topic submission" : FORM_LABELS[form]}
            aside={waiting(window) ? <Status tone="accent">Opens {showTime(waiting(window)!)}</Status> : window?.open ? <Status tone="done">Open</Status> : <Status>Closed to students</Status>}
          >
            <ApiForm key={`${window?.open}${window?.startsAt?.getTime()}${window?.deadline?.getTime()}`} url="/api/admin/topic-form" label={`Save ${FORM_LABELS[form].toLowerCase()}`}>
              <input type="hidden" name="form" value={form} />
              <div className="group flex flex-col gap-3">
                <fieldset className="min-w-0">
                  <legend className="mb-2 text-sm font-medium">{FORM_LABELS[form]}</legend>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["yes", "Started", "has-checked:border-success has-checked:bg-[#e0f3e9] has-checked:text-success [&_input]:accent-success"],
                        ["later", "Scheduled", "has-checked:bg-brand-soft has-checked:text-brand-ink"],
                        ["no", "Stopped", "has-checked:border-destructive has-checked:bg-[#fde8e8] has-checked:text-destructive [&_input]:accent-destructive"],
                      ] as const
                    ).map(([value, label, tone]) => (
                      <label key={value} className={cn(CHECK_ROW, "flex-1 has-checked:font-medium", tone)}>
                        <input type="radio" name="open" value={value} defaultChecked={value === (waiting(window) ? "later" : window?.open ? "yes" : "no")} className="size-4" />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                  <DateTimePicker id={`${form}-start`} name="startsAt" label="Start in IST" defaultTime="09:00" className="hidden group-has-[input[value=later]:checked]:flex" defaultValue={waiting(window) ? toInput(waiting(window)!) : ""} />
                  <DateTimePicker id={`${form}-deadline`} name="deadline" label="Deadline in IST (optional)" defaultValue={window?.deadline ? toInput(window.deadline) : ""} />
                </div>
              </div>
            </ApiForm>
          </Panel>
        ))}
      </div>
    </Shell>
  );
}
