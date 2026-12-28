import { z } from "zod";
import { resetAllocation } from "@/modules/allocation/admin";
import { handle } from "@/modules/auth/guard";

export const POST = (request: Request) =>
  handle(request, "super_admin", z.strictObject({ mode: z.enum(["withdraw", "delete"]) }), async (viewer, { mode }) => {
    await resetAllocation(viewer, mode);
    return {};
  });
