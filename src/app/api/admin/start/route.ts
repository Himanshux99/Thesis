import { z } from "zod";
import { startAllocation } from "@/modules/allocation/admin";
import { handle } from "@/modules/auth/guard";

export const POST = (request: Request) =>
  handle(request, "super_admin", z.strictObject({}), async (viewer) => {
    await startAllocation(viewer);
    return {};
  });
