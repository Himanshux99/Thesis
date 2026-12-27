import { z } from "zod";
import { db } from "@/lib/db";
import { createUser } from "@/modules/auth/create-user";
import { HttpError, isUniqueViolation } from "@/modules/auth/guard";

const text = (max: number) => z.string().trim().min(1).max(max);

export const signupSchema = z.strictObject({
  name: text(100),
  email: z.string().trim().toLowerCase().max(200).pipe(z.email().endsWith("@vit.edu.in", "Use your @vit.edu.in address")),
  password: z.string().min(8, "Use at least 8 characters").max(128),
  departmentId: text(100),
  cycleId: text(100).optional(), // needed only when several batches are open
  division: text(10).transform((v) => v.toUpperCase()),
  rollNumber: text(20).transform((v) => v.toUpperCase()),
});

// Students only. Addresses are not verified yet (no email).
export async function signUp(data: z.infer<typeof signupSchema>) {
  const open = await db.cycle.findMany({ where: { departmentId: data.departmentId, active: true }, select: { id: true } });
  if (!open.length) throw new HttpError(404, "Department not found");
  const cycle = data.cycleId ? open.find((c) => c.id === data.cycleId) : open.length === 1 ? open[0] : undefined;
  if (!cycle) throw new HttpError(400, "Choose your batch");
  const division = { departmentId: data.departmentId, name: data.division };
  if (!(await db.division.count({ where: division }))) throw new HttpError(400, "Choose a division from the list");
  try {
    await createUser({ ...data, role: "student", cycleId: cycle.id });
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, "That email or roll number already has an account");
    throw error;
  }
}
