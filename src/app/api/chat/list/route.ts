import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { listMessages } from "@/modules/chat";
import { id } from "@/modules/topics/schema";

export const POST = (request: Request) =>
  handle(request, ["student", "mentor"], z.strictObject({ teamId: id }), async (viewer, { teamId }) => ({
    data: { messages: await listMessages(viewer, teamId) },
  }), { reads: true });
