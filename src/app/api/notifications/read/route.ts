import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { markRead } from "@/modules/notifications";

export const POST = (request: Request) =>
  handle(
    request,
    ["student", "mentor", "super_admin"],
    z.strictObject({ id: z.string().min(1).max(100).optional() }),
    async (viewer, { id }) => {
      await markRead(viewer, id);
      return {};
    },
    { reads: true, noCycle: true },
  );
