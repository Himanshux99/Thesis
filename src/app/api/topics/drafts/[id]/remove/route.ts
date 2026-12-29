import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { deleteDraft } from "@/modules/topics/drafts";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "student", z.strictObject({}), async (viewer) => {
    await deleteDraft(viewer, (await params).id);
    return {};
  });
