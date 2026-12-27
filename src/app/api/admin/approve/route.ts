import { z } from "zod";
import { approveTeam } from "@/modules/allocation/admin";
import { handle } from "@/modules/auth/guard";

export const POST = (request: Request) =>
  handle(request, "super_admin", z.strictObject({ teamId: z.string().max(100) }), async (viewer, { teamId }) => {
    await approveTeam(viewer, teamId);
    return {};
  });
