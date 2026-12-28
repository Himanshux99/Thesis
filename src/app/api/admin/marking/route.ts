import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveMarking } from "@/modules/workflow/cycle";

// One category per line, as "Name: maximum".
const categories = z
  .string()
  .max(1000)
  .transform((text) =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [, name, max] = /^(.+?)\s*:\s*(\d+)$/.exec(line) ?? [];
        return { name: name ?? "", max: Number(max) };
      }),
  )
  .pipe(
    z
      .array(z.object({ name: z.string().min(1).max(60), max: z.number().int().min(1).max(100) }))
      .min(1)
      .max(10)
      .refine((list) => new Set(list.map((c) => c.name)).size === list.length),
  );

export const POST = (request: Request) =>
  handle(request, "super_admin", z.strictObject({ review: z.enum(["1", "2", "3"]), categories }), async (viewer, body) => {
    await saveMarking(viewer, body.review, body.categories);
    return {};
  });
