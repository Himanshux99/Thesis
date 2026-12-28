import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { changeList } from "@/modules/workflow/cycle";

const schema = z.strictObject({
  list: z.enum(["domain", "division"]),
  action: z.enum(["add", "remove", "rename", "activate", "deactivate"]),
  value: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(100).optional(),
});

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, change) => {
    await changeList(viewer, change);
    return {};
  });
