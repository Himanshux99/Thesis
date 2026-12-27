import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { removeMember } from "@/modules/teams";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ userId: z.string().max(100) }), async (viewer, { userId }) => {
    await removeMember(viewer, userId);
    return {};
  });
