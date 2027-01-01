import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { db } from "./db";

export const auth = betterAuth({
  database: prismaAdapter(db, { provider: "postgresql" }),
  // Sign-up goes through /api/signup, which checks the domain and fixes the role.
  emailAndPassword: { enabled: true, disableSignUp: true },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await db.user.findUnique({ where: { id: session.userId }, select: { disabledAt: true } });
          if (user?.disabledAt) throw new APIError("FORBIDDEN", { message: "This account is disabled" });
        },
      },
    },
  },
  user: {
    additionalFields: {
      role: { type: "string", input: false },
      departmentId: { type: "string", input: false },
      branch: { type: "string", input: false, required: false },
      division: { type: "string", input: false, required: false },
      rollNumber: { type: "string", input: false, required: false },
      cycleId: { type: "string", input: false, required: false },
    },
  },
});
