import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveFeedback } from "@/modules/reviews";
import { review } from "../schema";

export const POST = (request: Request) =>
  handle(request, ["mentor", "super_admin"], z.strictObject({ ...review, feedback: z.string().trim().min(1).max(2000) }), async (viewer, body) => {
    await saveFeedback(viewer, body.teamId, body.number, body.feedback);
    return {};
  }, { onTeam: true });
