import { z } from "zod";
import { endAllocation, resetAllocation } from "@/modules/allocation/admin";
import { handle } from "@/modules/auth/guard";

export const POST = (request: Request) =>
  handle(request, "super_admin", z.strictObject({ mode: z.enum(["end", "withdraw", "delete"]) }), async (viewer, { mode }) => {
    await (mode === "end" ? endAllocation(viewer) : resetAllocation(viewer, mode));
    return {};
  });
