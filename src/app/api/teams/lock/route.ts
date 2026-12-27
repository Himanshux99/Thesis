import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { lockTeam } from "@/modules/teams";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({}), async (viewer) => {
    await lockTeam(viewer);
    return {};
  });
