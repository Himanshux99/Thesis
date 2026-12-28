import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { decideTopic } from "@/modules/topics";

const schema = z.strictObject({
  decision: z.enum(["approve", "changes", "reject"]),
  version: z.coerce.number().int(),
  feedback: z.string().trim().max(2000).optional(),
});

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, ["mentor", "super_admin"], schema, async (viewer, { decision, version, feedback }) => {
    await decideTopic(viewer, (await params).id, decision, version, feedback || undefined);
    return {};
  }, { onTeam: true });
