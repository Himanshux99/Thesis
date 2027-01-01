import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveDivisions } from "@/modules/workflow/cycle";

const table = z
  .string()
  .max(5000)
  .transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      ctx.addIssue("Invalid table");
      return z.NEVER;
    }
  })
  .pipe(z.record(z.string().trim().min(1).max(40), z.array(z.string().trim().toUpperCase().min(1).max(10)).max(10)));

export const POST = (request: Request) =>
  handle(request, "super_admin", z.strictObject({ table }), async (viewer, body) => {
    await saveDivisions(viewer, body.table);
    return {};
  });
