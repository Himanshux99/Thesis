import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { rejectReview } from "@/modules/reviews";
import { review } from "../schema";

export const POST = (request: Request) =>
  handle(request, ["mentor", "super_admin"], z.strictObject({ ...review, reason: z.string().trim().min(3).max(2000) }), async (viewer, body) => {
    await rejectReview(viewer, body.teamId, body.number, body.reason);
    return {};
  }, { onTeam: true });
