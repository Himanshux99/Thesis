import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { Empty, Panel } from "@/components/blocks";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { buttonVariants } from "@/components/ui/button";
import { showTime } from "@/lib/time";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";
import { pageViewer } from "@/modules/auth/page-viewer";
import { allMarks } from "@/modules/reviews";
import { MarkList } from "./mark-list";

export default async function MarksPage({ searchParams }: { searchParams: Promise<{ q?: string; review?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const { name, marking, teams } = await allMarks(viewer);
  const { q = "", review: only = "" } = await searchParams;
  const marked = teams.filter((t) => t.reviews.length);
  return (
    <Shell
      viewer={viewer}
      title={`Marks, ${name}`}
      actions={
        teams.length > 0 && (
          <a href="/api/admin/marks/export" download className={buttonVariants({ variant: "outline", size: "sm" })}>
            Download marks report
          </a>
        )
      }
    >
      {!marked.length && (
        <Empty icon={ClipboardCheckIcon} title="No review is completed yet.">
          Marks appear here once a mentor completes a team&apos;s review.
        </Empty>
      )}
      {marked.length > 0 && (
        <MarkList
          initial={{ q, review: only }}
          options={REVIEWS.map((n) => [String(n), reviewName(n)])}
          teams={marked.map((team) => ({
            id: team.id,
            code: team.code,
            label: team.groupId ?? team.code,
            text: `${team.groupId ?? ""} ${team.code} ${team.topics[0]?.title ?? ""} ${team.requests[0]?.mentor.name ?? ""} ${team.members.map((m) => `${m.user.name} ${m.user.rollNumber ?? ""}`).join(" ")}`,
            head: (
            <p className="text-sm break-words">
              Guide: {team.requests[0]?.mentor.name ?? "none"}. Title: {team.topics[0]?.title ?? "none"}.
            </p>
            ),
            reviews: team.reviews.map((review) => {
              const categories = marking[`${review.number}` as "1" | "2" | "3"];
              return {
                number: String(review.number),
                completion: review.completion ?? 0,
                node: (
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
                ),
              };
            }),
          }))}
        />
      )}
    </Shell>
  );
}
