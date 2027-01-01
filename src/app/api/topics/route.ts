import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { addTopic } from "@/modules/topics";
import { id, topicFields } from "@/modules/topics/schema";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ teamId: id, draftId: id.optional(), ...topicFields }), async (viewer, { teamId, draftId, ...input }) => ({
    status: 201,
    data: await addTopic(viewer, teamId, input, draftId),
  }));
