import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { removeAttachment } from "@/modules/files";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "student", z.strictObject({}), async (viewer) => {
    await removeAttachment(viewer, (await params).id);
    return {};
  });
