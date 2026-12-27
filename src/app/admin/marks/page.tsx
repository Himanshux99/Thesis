import { ClipboardListIcon } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { Empty, Panel } from "@/components/blocks";
import { HttpError } from "@/modules/auth/guard";
import { pageViewer } from "@/modules/auth/page-viewer";
import { allMarks } from "@/modules/reviews";

export default async function MarksPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const viewer = await pageViewer("super_admin");
  if (!viewer.scope.cycleId) redirect("/admin/cycle");
  const found = await allMarks(viewer, (await searchParams).cycle).catch((error) => {
    if (error instanceof HttpError) notFound();
    throw error;
  });
  const { name, marking, teams } = found;
  const marked = teams.filter((t) => t.reviews.length);
  return (
    <Shell viewer={viewer} title={`Marks, ${name}`}>
      {!marked.length && (
        <Empty icon={ClipboardListIcon} title="No review is completed yet.">
          Marks appear here once a mentor completes a team&apos;s review.
        </Empty>
      )}
      {marked.map((team) => (
        <Panel key={team.id} data-testid={`marks-${team.code}`} title={<span className="font-mono">{team.groupId ?? team.code}</span>}>
            {team.reviews.map((review) => {
              const categories = marking[`${review.number}` as "1" | "2"];
              return (
                <div key={review.id}>
                  <p className="font-medium">
                    Review {review.number}, {review.completion}% complete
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
