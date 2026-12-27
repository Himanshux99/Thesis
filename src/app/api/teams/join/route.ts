import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { joinTeam } from "@/modules/teams";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ code: z.string().max(20) }), async (viewer, { code }) => {
    await joinTeam(viewer, code);
    return {};
  });
