import { z } from "zod";
import { dateTimeInput } from "@/lib/time";
import { handle } from "@/modules/auth/guard";
import { decideExtension } from "@/modules/workflow";

const schema = z.strictObject({ decision: z.enum(["approve", "reject"]), deadline: dateTimeInput });

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "super_admin", schema, async (viewer, body) => {
    await decideExtension(viewer, (await params).id, body.decision, body.deadline);
    return {};
  });
