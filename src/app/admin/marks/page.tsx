import { ClipboardListIcon } from "lucide-react";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { Empty, Panel } from "@/components/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { showTime } from "@/lib/time";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";
import { pageViewer } from "@/modules/auth/page-viewer";
import { allMarks } from "@/modules/reviews";

export default async function MarksPage({ searchParams }: { searchParams: Promise<{ q?: string; review?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const { name, marking, teams } = await allMarks(viewer);
  const { q = "", review: only = "" } = await searchParams;
  const needle = q.trim().toLowerCase();
  const marked = teams
    .map((t) => ({ ...t, reviews: t.reviews.filter((r) => !only || String(r.number) === only) }))
    .filter((t) => t.reviews.length)
    .filter((t) =>
      `${t.groupId} ${t.code} ${t.topics[0]?.title} ${t.requests[0]?.mentor.name} ${t.members.map((m) => `${m.user.name} ${m.user.rollNumber}`).join(" ")}`
        .toLowerCase()
        .includes(needle),
    );
  const evaluations = marked.flatMap((t) => t.reviews);
  const average = evaluations.length ? Math.round(evaluations.reduce((sum, r) => sum + (r.completion ?? 0), 0) / evaluations.length) : 0;
  return (
    <Shell viewer={viewer} title={`Marks, ${name}`}>
      <form role="search" className="flex flex-wrap gap-2">
        <Input name="q" type="search" defaultValue={q} aria-label="Find marks" placeholder="Group, student, guide or title" className="w-auto flex-1" />
        <NativeSelect name="review" defaultValue={only} aria-label="Review" className="w-auto">
          <NativeSelectOption value="">All reviews</NativeSelectOption>
          {REVIEWS.map((n) => (
            <NativeSelectOption key={n} value={String(n)}>
              {reviewName(n)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button type="submit" variant="outline">
          Find
        </Button>
      </form>
      <p className="font-medium">
        {evaluations.length} evaluations, {marked.length} teams, average completion {average}%
      </p>
      {!marked.length && (
        <Empty icon={ClipboardListIcon} title={q || only ? "Nothing matches." : "No review is completed yet."}>
          Marks appear here once a mentor completes a team&apos;s review.
        </Empty>
      )}
      {marked.map((team) => (
        <Panel key={team.id} data-testid={`marks-${team.code}`} title={<span className="font-mono">{team.groupId ?? team.code}</span>}>
            <p className="text-sm break-words">
              Guide: {team.requests[0]?.mentor.name ?? "none"}. Title: {team.topics[0]?.title ?? "none"}.
            </p>
            {team.reviews.map((review) => {
              const categories = marking[`${review.number}` as "1" | "2" | "3"];
              return (
                <div key={review.id}>
                  <p className="font-medium">
                    {reviewName(review.number)}, {review.completion}% complete
                    {review.completedAt && `, evaluated ${showTime(review.completedAt)}`}
                  </p>
                  <p className="text-sm break-words text-muted-foreground">
                    {[
                      ["Category", review.category],
                      ["Project type", review.projectType],
                      ["Domain", review.domain],
                      ["Quality grade", review.qualityGrade],
                      ["Nature", review.nature],
                      ["Remarks", review.remarks],
                    ]
                      .filter(([, value]) => value)
                      .map(([label, value]) => `${label}: ${value}`)
                      .join(". ")}
                  </p>
                  {team.members.map(({ user }) => {
                    const marks = review.marks.find((m) => m.userId === user.id)?.marks as Record<string, number> | undefined;
                    return (
                      <p key={user.id} className="border-t py-2 break-words">
                        {user.name} {user.rollNumber}:{" "}
                        {marks
                          ? `${Object.values(marks).reduce((a, b) => a + b, 0)} / ${categories.reduce((sum, c) => sum + c.max, 0)} (${categories
                              .map((c) => `${c.name} ${marks[c.name] ?? 0}`)
                              .join(", ")})`
                          : "not marked"}
                      </p>
                    );
                  })}
                </div>
              );
            })}
        </Panel>
      ))}
    </Shell>
  );
}
