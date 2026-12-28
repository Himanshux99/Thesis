import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { listMessages } from "@/modules/chat";
import { id } from "@/modules/topics/schema";

export const POST = (request: Request) =>
  handle(request, ["student", "mentor", "super_admin"], z.strictObject({ teamId: id, thread: z.string().max(120).default("") }), async (viewer, { teamId, thread }) => ({
    data: { messages: await listMessages(viewer, teamId, thread) },
  }), { reads: true });
