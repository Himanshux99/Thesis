import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { answerInvite } from "@/modules/teams";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "student", z.strictObject({ action: z.enum(["accept", "decline", "cancel"]) }), async (viewer, { action }) => {
    await answerInvite(viewer, (await params).id, action);
    return {};
  });
