import { errorResponse, getViewer, HttpError } from "@/modules/auth/guard";
import { allMarks } from "@/modules/reviews";
import { marksCsv } from "@/modules/reviews/report";

export async function GET(request: Request) {
  try {
    const viewer = await getViewer(request.headers);
    if (viewer.user.role !== "super_admin") throw new HttpError(403, "You are not allowed to do this");
    if (!viewer.scope.cycleId) throw new HttpError(409, "Create a batch first");
    const report = await allMarks(viewer);
    return new Response(marksCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="marks-${report.name.replace(/[^\w-]+/g, "-")}.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
