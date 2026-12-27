import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { editTopic } from "@/modules/topics";
import { topicFields } from "@/modules/topics/schema";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(request, "student", z.strictObject(topicFields), async (viewer, input) => {
    await editTopic(viewer, (await params).id, input);
    return {};
  });
