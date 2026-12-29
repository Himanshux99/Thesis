import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { sendMessage } from "@/modules/chat";
import { id } from "@/modules/topics/schema";

export const POST = (request: Request) =>
  handle(request, ["student", "mentor", "super_admin"], z.strictObject({ teamId: id, body: z.string().trim().min(1).max(2000) }), async (viewer, message) => {
    await sendMessage(viewer, message.teamId, message.body);
    return { status: 201 };
  }, { onTeam: true });
