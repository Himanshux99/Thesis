import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { createMentor } from "@/modules/users/admin";

const schema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().max(200).pipe(z.email().endsWith("@vit.edu.in")),
  password: z.string().min(8).max(128),
});

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, mentor) => {
    await createMentor(viewer, mentor);
    return { status: 201 };
  });
