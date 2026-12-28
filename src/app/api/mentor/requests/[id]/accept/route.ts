import { z } from "zod";
import { decide } from "@/modules/allocation";
import { handle } from "@/modules/auth/guard";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, ["mentor", "super_admin"], z.strictObject({}), async (viewer) => {
    await decide(viewer, (await params).id, "accept");
    return {};
  });
