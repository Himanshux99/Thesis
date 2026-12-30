import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { errorResponse, HttpError, readBody } from "@/modules/auth/guard";

const schema = z.strictObject({ password: z.string().min(8).max(128), again: z.string().max(128) });

// Not through `handle`, which turns away exactly the people who need this.
export async function POST(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) throw new HttpError(401, "Please log in");
    const userId = session.user.id;
    const { password, again } = await readBody(request, schema);
    if (password !== again) throw new HttpError(400, "The passwords do not match");
    const account = await db.account.findFirst({
      where: { userId, providerId: "credential" },
      select: { password: true, user: { select: { mustChangePassword: true, disabledAt: true } } },
    });
    if (!account?.password || !account.user.mustChangePassword || account.user.disabledAt) {
      throw new HttpError(409, "Change your password from your account page");
    }
    const ctx = await auth.$context;
    if (await ctx.password.verify({ hash: account.password, password })) throw new HttpError(400, "Choose a password different from the current one");
    await db.$transaction([
      db.account.updateMany({ where: { userId, providerId: "credential" }, data: { password: await ctx.password.hash(password) } }),
      db.user.update({ where: { id: userId }, data: { mustChangePassword: false } }),
      // Whoever else got in with the imported password is logged out.
      db.session.deleteMany({ where: { userId, id: { not: session.session.id } } }),
    ]);
    return Response.json({});
  } catch (error) {
    return errorResponse(error);
  }
}
