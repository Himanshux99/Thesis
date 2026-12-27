import { z } from "zod";
import { handle } from "@/modules/auth/guard";
import { searchStudents } from "@/modules/teams";

export const POST = (request: Request) =>
  handle(request, "student", z.strictObject({ query: z.string().trim().min(3).max(100) }), async (viewer, { query }) => ({
    data: { students: await searchStudents(viewer, query) },
  }), { reads: true });
