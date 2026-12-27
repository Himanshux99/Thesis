import { z } from "zod";
import { manualMatch } from "@/modules/allocation/admin";
import { handle } from "@/modules/auth/guard";

const schema = z.strictObject({ teamId: z.string().max(100), mentorId: z.string().max(100) });

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, { teamId, mentorId }) => {
    await manualMatch(viewer, teamId, mentorId);
    return {};
  });
