import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { saveOwnDetails } from "@/modules/users/admin";

const schema = z.strictObject({ branch: z.string().trim().min(1).max(40), division: z.string().trim().min(1).max(10), rollNumber: z.string().trim().min(1).max(20) });

export const POST = (request: Request) =>
  handle(request, "student", schema, async (viewer, body) => {
    await saveOwnDetails(viewer, body);
    return {};
  });
