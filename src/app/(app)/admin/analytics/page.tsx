import { redirect } from "next/navigation";
import { Empty, Meter, Panel, Stats } from "@/components/blocks";
import { CheckIcon } from "@/components/icons/check";
import { GraduationCapIcon } from "@/components/icons/graduation-cap";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { UsersRoundIcon } from "@/components/icons/users-round";
import { ChartColumnIcon } from "@/components/icons/chart-column";
import { Shell } from "@/components/shell";
import { analytics } from "@/modules/analytics";
import { pageViewer } from "@/modules/auth/page-viewer";

const percent = (part: number, all: number) => (all ? Math.round((part / all) * 100) : 0);
const score = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);

// One labelled bar. The value is written out, so nothing depends on reading the bar.
function Bar({ label, value, max, text, note }: { label: string; value: number; max: number; text: string; note?: string }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
      <span className="min-w-0 break-words">{label}</span>
      <span className="text-right tabular-nums">{text}</span>
      <Meter value={value} max={max} className="col-span-2 h-2" />
      {note && <span className="col-span-2 text-[13px] text-muted-foreground">{note}</span>}
    </li>
  );
}

export default async function AnalyticsPage() {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const { totals, stages, reviews, mentors, capacity, classes, domains } = await analytics(viewer);
  const name = viewer.batches.find((b) => b.id === viewer.scope.cycleId)?.name;

  return (
    <Shell viewer={viewer} title={`Analytics, ${name}`}>
      {!totals.students && !totals.teams ? (
        <Empty icon={ChartColumnIcon} title="Nothing to count yet">
          Numbers appear once students are in this batch.
        </Empty>
      ) : (
        <>
          <Stats
            items={[
              ["Students", totals.students, UserPlusIcon],
              ["In a team", `${percent(totals.teamed, totals.students)}%`, UsersRoundIcon],
              ["Teams with a mentor", `${percent(totals.teamsMentored, totals.teams)}%`, GraduationCapIcon],
              ["Average mark", score(totals.average), CheckIcon],
            ]}
          />

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel title="Progress">
              <ul className="flex flex-col gap-3">
                <Bar label="Students in a team" value={totals.teamed} max={totals.students} text={`${totals.teamed} of ${totals.students} students`} />
                {stages.map((s) => (
                  <Bar key={s.label} label={s.label} value={s.value} max={totals.teams} text={`${s.value} of ${totals.teams} teams`} />
                ))}
              </ul>
            </Panel>

            <Panel title="Mentor workload">
              {!mentors.length ? (
                <p className="text-muted-foreground">No mentor is in this batch yet. Import them under Users.</p>
              ) : (
                <ul className="flex max-h-[420px] flex-col gap-3 overflow-y-auto">
                  {mentors.map((m) => (
                    <Bar
                      key={m.id}
                      label={m.name}
                      value={m.taken}
                      max={capacity}
                      text={`${m.taken} of ${capacity} teams`}
                      note={`${m.first} first choice · ${m.declined} declined or missed`}
                    />
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <h2 className="mt-1 text-[17px] font-medium tracking-tight">Marks</h2>
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {reviews.map((review) => (
              <Panel key={review.name} title={review.name}>
                {!review.marked ? (
                  <p className="text-muted-foreground">No student is marked yet.</p>
                ) : (
                  <>
                    <p className="text-sm">
                      <span className="block text-[28px] leading-none font-medium tracking-tight tabular-nums">{score(review.average)}</span>
                      <span className="text-muted-foreground">
                        average · {review.marked} marked · lowest {score(review.lowest)}, highest {score(review.highest)}
                      </span>
                    </p>
                    <figure className="flex flex-col gap-1.5">
                      <figcaption className="text-sm font-medium">Students by score (%)</figcaption>
                      <ul className="grid grid-cols-5 gap-0.5 text-center text-[12.5px] tabular-nums">
                        {review.bands.map((band) => (
                          <li key={band.label} title={`${band.count} students scored ${band.label}%`} className="flex flex-col items-center gap-1">
                            <span>{band.count}</span>
                            <span aria-hidden="true" className="flex h-20 w-full items-end justify-center border-b">
                              <span
                                className="w-full max-w-6 rounded-t bg-brand"
                                style={{ height: `${percent(band.count, Math.max(...review.bands.map((b) => b.count)))}%` }}
                              />
                            </span>
                            <span className="text-muted-foreground">{band.label}</span>
                          </li>
                        ))}
                      </ul>
                    </figure>
                    <ul className="flex flex-col gap-2.5 border-t pt-3">
                      {review.categories.map((c) => (
                        <Bar key={c.name} label={c.name} value={c.average ?? 0} max={100} text={score(c.average)} />
                      ))}
                    </ul>
                  </>
                )}
              </Panel>
            ))}
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel title="Branches and divisions">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b">
                      {["Class", "Students", "In a team", "With a mentor", "Average mark"].map((head, i) => (
                        <th key={head} scope="col" className={i ? "py-2 pl-2 text-right font-medium" : "py-2 font-medium"}>
                          {head}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {classes.map((c) => (
                      <tr key={c.name}>
                        <th scope="row" className="py-2 font-medium">
                          {c.name}
                        </th>
                        {[c.students, `${percent(c.teamed, c.students)}%`, `${percent(c.mentored, c.students)}%`, score(c.average)].map((value, i) => (
                          <td key={i} className="py-2 pl-2 text-right">
                            {value}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel title="Domains teams chose">
              {!domains.length ? (
                <p className="text-muted-foreground">No team has chosen a domain yet.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {domains.map((d) => (
                    <Bar key={d.name} label={d.name} value={d.teams} max={totals.teams} text={`${d.teams} of ${totals.teams} teams`} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </Shell>
  );
}
