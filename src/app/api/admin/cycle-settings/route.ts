import { z } from "zod";
import { dateTimeInput } from "@/lib/time";
import { handle } from "@/modules/auth/guard";
import { saveCycleSettings } from "@/modules/workflow/cycle";

const schema = z.strictObject({ formationDeadline: dateTimeInput, minDomains: z.coerce.number().int().min(0).max(10) });

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, settings) => {
    await saveCycleSettings(viewer, settings);
    return {};
  });
