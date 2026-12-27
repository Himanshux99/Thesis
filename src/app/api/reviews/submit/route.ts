import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { submitReview } from "@/modules/reviews";
import { percent, review } from "../schema";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ ...review, completion: percent }), async (viewer, body) => {
    await submitReview(viewer, body.teamId, body.number, body.completion);
    return {};
  });
