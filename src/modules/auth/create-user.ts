import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

// Used by sign-up, the seed script and tests. Better Auth's own sign-up stays closed.
export async function createUser(user: {
  email: string;
  name: string;
  password: string;
  role: "student" | "mentor" | "super_admin";
  departmentId: string;
  branch?: string;
  division?: string;
  rollNumber?: string;
  cycleId?: string;
}) {
  const ctx = await auth.$context;
  const { password, ...data } = user;
  const created = await ctx.internalAdapter.createUser(
    { ...data, email: data.email.toLowerCase(), emailVerified: false },
    { method: "admin" },
  );
  try {
    await ctx.internalAdapter.linkAccount({
      userId: created.id,
      providerId: "credential",
      accountId: created.id,
      password: await ctx.password.hash(password),
    });
  } catch (error) {
    // An account without a password would block this email for good.
    await db.user.delete({ where: { id: created.id } });
    throw error;
  }
  return created;
}
