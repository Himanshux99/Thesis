import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { changeList } from "@/modules/workflow/cycle";

const schema = z.strictObject({
  list: z.literal("domain"),
  action: z.enum(["add", "remove", "rename", "activate", "deactivate"]),
  value: z.string().trim().min(1).max(1000), // several domains can be added at once
  name: z.string().trim().min(1).max(100).optional(),
});

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, change) => {
    await changeList(viewer, change);
    return {};
  });
