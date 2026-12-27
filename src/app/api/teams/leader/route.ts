import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { changeLeader } from "@/modules/teams";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ userId: z.string().max(100) }), async (viewer, { userId }) => {
    await changeLeader(viewer, userId);
    return {};
  });
