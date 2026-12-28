import { errorResponse, getViewer, HttpError } from "@/modules/auth/guard";
import { mentorOverview, overviewCsv } from "@/modules/overview";

export async function GET(request: Request) {
  try {
    const viewer = await getViewer(request.headers);
    if (viewer.user.role !== "super_admin") throw new HttpError(403, "You are not allowed to do this");
    if (!viewer.scope.cycleId) throw new HttpError(409, "Create a batch first");
    return new Response(overviewCsv(await mentorOverview(viewer)), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="mentor-overview.csv"',
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
