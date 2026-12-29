import { z } from "zod";
import { handle, HttpError } from "@/modules/auth/guard";
import { saveGithub } from "@/modules/topics";
import { id } from "@/modules/topics/schema";

const REPO = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/;

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ teamId: id, url: z.string().trim().max(300) }), async (viewer, body) => {
    if (!REPO.test(body.url)) throw new HttpError(400, "Enter your repository link, like https://github.com/owner/project");
    await saveGithub(viewer, body.teamId, body.url);
    return {};
  });
