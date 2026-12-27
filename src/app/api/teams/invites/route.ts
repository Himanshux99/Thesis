import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { invite } from "@/modules/teams";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ email: z.email().endsWith("@vit.edu.in").max(200) }), async (viewer, { email }) => {
    await invite(viewer, email);
    return {};
  });
