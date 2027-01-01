import { z } from "zod";
import { ENTRY_WORDS, tooLong } from "@/lib/words";
import { handle } from "@/modules/auth/guard";
import { saveEntry } from "@/modules/reviews";
import { id } from "@/modules/topics/schema";
import { review } from "../schema";

const schema = z.strictObject({ ...review, userId: id, text: z.string().trim().min(1).max(5000).refine((text) => !tooLong(text, ENTRY_WORDS)) });

export const POST = (request: Request) =>
  handle(request, "student", schema, async (viewer, body) => {
    await saveEntry(viewer, body.teamId, body.number, body.userId, body.text);
    return {};
  });
