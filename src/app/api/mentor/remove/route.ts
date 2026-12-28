import { z } from "zod";
import { removeTeam } from "@/modules/allocation";
import { handle } from "@/modules/auth/guard";
import { id } from "@/modules/topics/schema";

export const POST = (request: Request) =>
  handle(request, ["mentor", "super_admin"], z.strictObject({ teamId: id }), async (viewer, { teamId }) => {
    await removeTeam(viewer, teamId);
    return {};
  });
