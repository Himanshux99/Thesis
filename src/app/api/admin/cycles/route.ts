import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { activateCycle, createCycle } from "@/modules/workflow/cycle";

const schema = z.union([
  z.strictObject({ name: z.string().trim().min(1).max(40) }),
  z.strictObject({ activate: z.string().min(1).max(100) }),
]);

export const POST = (request: Request) =>
  handle(
    request,
    "super_admin",
    schema,
    async (viewer, body) => {
      if ("activate" in body) {
        await activateCycle(viewer, body.activate);
        return {};
      }
      await createCycle(viewer, body.name);
      return { status: 201 };
    },
    { noCycle: true },
  );
