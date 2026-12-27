import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { createTeams } from "@/modules/teams/admin";
import { id } from "@/modules/topics/schema";

// One hand-picked team (`students`), or the previewed random teams, each as "id,id,id".
const schema = z.union([
  z.strictObject({ students: z.array(id).min(1).max(4) }),
  z.strictObject({
    teams: z
      .array(
        z
          .string()
          .max(500)
          .transform((v) => v.split(","))
          .pipe(z.array(id).min(1).max(4)),
      )
      .min(1)
      .max(200),
  }),
]);

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, body) => {
    await createTeams(viewer, "students" in body ? [body.students] : body.teams);
    return { status: 201 };
  });
