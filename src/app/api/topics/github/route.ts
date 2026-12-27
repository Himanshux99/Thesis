import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveGithub } from "@/modules/topics";
import { id } from "@/modules/topics/schema";

const url = z
  .string()
  .trim()
  .max(300)
  .regex(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/);

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ teamId: id, url }), async (viewer, body) => {
    await saveGithub(viewer, body.teamId, body.url);
    return {};
  });
