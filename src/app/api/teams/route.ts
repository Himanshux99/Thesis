import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { createTeam } from "@/modules/teams";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({}), async (viewer) => ({ status: 201, data: await createTeam(viewer) }));
