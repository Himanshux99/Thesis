import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { id } from "@/modules/topics/schema";
import { requestExtension } from "@/modules/workflow";
import { FORMS } from "@/modules/workflow/forms";

const schema = z.strictObject({ teamId: id, form: z.enum(FORMS).default("topic"), reason: z.string().trim().min(3).max(500) });

export const POST = (request: Request) =>
  handle(request, "student", schema, async (viewer, body) => {
    await requestExtension(viewer, body.teamId, body.form, body.reason);
    return {};
  });
