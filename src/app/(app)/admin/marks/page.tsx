import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { Empty } from "@/components/blocks";
import { ClipboardCheckIcon } from "@/components/icons/clipboard-check";
import { buttonVariants } from "@/components/ui/button";
import { showTime } from "@/lib/time";
import { REVIEWS, reviewName } from "@/modules/workflow/forms";
import { pageViewer } from "@/modules/auth/page-viewer";
import { allMarks } from "@/modules/reviews";
import { MarkList } from "./mark-list";

export default async function MarksPage({ searchParams }: { searchParams: Promise<{ q?: string; review?: string; division?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const { name, marking, teams } = await allMarks(viewer);
  const { q = "", review = "", division = "" } = await searchParams;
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
      {!teams.some((t) => t.reviews.length) ? (
        <Empty icon={ClipboardCheckIcon} title="No review is completed yet.">
          Marks appear here once a mentor completes a team&apos;s review.
        </Empty>
      ) : (
        <MarkList
          initial={{ q, review, division }}
          reviews={REVIEWS.map((n) => ({ number: String(n), name: reviewName(n), categories: marking[`${n}` as const] }))}
          teams={teams.map((team) => ({
            id: team.id,
            code: team.code,
            label: team.groupId ?? team.code,
            guide: team.requests[0]?.mentor.name ?? "none",
            title: team.topics[0]?.title ?? "none",
            members: [...team.members]
              .sort((a, b) => (a.user.rollNumber ?? "").localeCompare(b.user.rollNumber ?? "", undefined, { numeric: true }))
              .map(({ user }) => ({
                id: user.id,
                name: user.name,
                roll: user.rollNumber ?? "",
                division: `${user.branch ?? ""} ${user.division ?? ""}`.trim(),
              })),
            reviews: team.reviews.map((r) => ({
              number: String(r.number),
              completion: r.completion ?? 0,
              evaluated: r.completedAt ? showTime(r.completedAt) : "",
              details: [
                ["Category", r.category],
                ["Project type", r.projectType],
                ["Domain", r.domain],
                ["Quality grade", r.qualityGrade],
                ["Nature", r.nature],
                ["Remarks", r.remarks],
              ].flatMap(([label, value]) => (value ? [`${label}: ${value}`] : [])),
              marks: Object.fromEntries(r.marks.map((m) => [m.userId, m.marks as Record<string, number>])),
            })),
          }))}
        />
      )}
    </Shell>
  );
}
