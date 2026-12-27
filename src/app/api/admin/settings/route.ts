import { z } from "zod";
import { saveSettings } from "@/modules/allocation/admin";
import { handle } from "@/modules/auth/guard";

import { dateTimeInput } from "@/lib/time";

// Blank round fields are allowed and ignored.
const schema = z.strictObject({
  capacity: z.coerce.number().int().min(3).max(4),
  deadlines: z.array(dateTimeInput).max(12),
  mentorsToRank: z.coerce.number().int().min(1).max(20).optional(),
  mentorIds: z.array(z.string().max(100)).max(200).optional(),
  rankingDeadline: dateTimeInput.optional(),
});

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, settings) => {
    await saveSettings(viewer, settings);
    return {};
  });
