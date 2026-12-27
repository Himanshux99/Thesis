import { z } from "zod";
import { savePreferences } from "@/modules/allocation";
import { handle } from "@/modules/auth/guard";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ mentorIds: z.array(z.string().max(100)).max(20) }), async (viewer, { mentorIds }) => {
    await savePreferences(viewer, mentorIds);
    return {};
  });
