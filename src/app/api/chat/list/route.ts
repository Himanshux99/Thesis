import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { listMessages } from "@/modules/chat";
import { id } from "@/modules/topics/schema";

export const POST = (request: Request) =>
  handle(request, ["student", "mentor", "super_admin"], z.strictObject({ teamId: id, since: z.iso.datetime().optional() }), async (viewer, { teamId, since }) => ({
    data: { messages: await listMessages(viewer, teamId, since) },
  }), { reads: true });
