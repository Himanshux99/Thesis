import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { createCycle, promote, setCycleActive } from "@/modules/workflow/cycle";

const id = z.string().min(1).max(100);
const schema = z.union([
  z.strictObject({ name: z.string().trim().min(1).max(40) }),
  z.strictObject({ close: id }),
  z.strictObject({ reopen: id }),
  z.strictObject({ from: id, to: id }),
]);

export const POST = (request: Request) =>
  handle(
    request,
    "super_admin",
    schema,
    async (viewer, body) => {
      if ("name" in body) {
        await createCycle(viewer, body.name);
        return { status: 201 };
      }
      if ("from" in body) await promote(viewer, body.from, body.to);
      else await setCycleActive(viewer, "close" in body ? body.close : body.reopen, "reopen" in body);
      return {};
    },
    // These must work while a closed batch is on screen.
    { noCycle: true, reads: true },
  );
