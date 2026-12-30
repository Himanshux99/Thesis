import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { importUsers } from "@/modules/users/import";

const schema = z.strictObject({ role: z.enum(["student", "mentor"]), csv: z.string().max(500_000) });

export const POST = (request: Request) =>
  handle(request, "super_admin", schema, async (viewer, { role, csv }) => {
    const data = await importUsers(viewer, role, csv);
    return { status: data.errors.length ? 422 : 200, data };
  });
