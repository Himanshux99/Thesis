import { z } from "zod";
import { dateTimeInput } from "@/lib/time";
import { handle } from "@/modules/auth/guard";
import { saveForm } from "@/modules/workflow";
import { FORMS } from "@/modules/workflow/forms";

const schema = z.strictObject({ form: z.enum(FORMS).default("topic"), open: z.enum(["yes", "no", "later"]), startsAt: dateTimeInput.default(""), deadline: dateTimeInput });

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, body) => {
    await saveForm(viewer, body.form, body.open, body.deadline, body.startsAt);
    return {};
  });
