import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { markRead } from "@/modules/notifications";

export const POST = (request: Request) =>
  handle(
    request,
    ["student", "mentor", "super_admin"],
    z.strictObject({}),
    async (viewer) => {
      await markRead(viewer);
      return {};
    },
    { reads: true, noCycle: true },
  );
