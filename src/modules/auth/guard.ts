import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export type Role = "student" | "mentor" | "super_admin";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Who is asking, and the department and cycle everything they touch must belong to.
export async function getViewer(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session) throw new HttpError(401, "Please log in");
  // Students stay in the cycle they signed up in; staff work in the department's active one.
  // Both come from the session, so the two queries can run together.
  const { id, cycleId, departmentId } = session.user;
  const [user, cycle] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id } }),
    db.cycle.findFirst({ where: cycleId ? { id: cycleId } : { departmentId: departmentId!, active: true } }),
  ]);
  if (user.disabledAt) throw new HttpError(401, "This account is disabled");
  // An admin of a new department gets in without one, to create it.
  if (!cycle && user.role !== "super_admin") throw new HttpError(409, "Your department has no active project cycle");
  return {
    user,
    scope: { cycleId: cycle?.id ?? "", departmentId: user.departmentId },
    // A past cycle can be read but not changed.
    readOnly: !!cycle && !cycle.active,
  };
}

export type Viewer = Awaited<ReturnType<typeof getViewer>>;

export const hasRole = (user: { role: Role; isMentor: boolean }, role: Role) =>
  user.role === role || (role === "mentor" && user.isMentor);

export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

// Every API goes through here: login, then role, then body.
export async function handle<T>(
  request: Request,
  role: Role | Role[],
  schema: z.ZodType<T>,
  run: (viewer: Viewer, body: T) => Promise<{ status?: number; data?: object }>,
  // `reads`: changes nothing, so a past cycle allows it. `noCycle`: works before the first cycle exists.
  options: { reads?: boolean; noCycle?: boolean } = {},
) {
  try {
    const viewer = await getViewer(request.headers);
    if (![role].flat().some((r) => hasRole(viewer.user, r))) throw new HttpError(403, "You are not allowed to do this");
    if (viewer.readOnly && !options.reads) throw new HttpError(409, "This project cycle has ended");
    if (!viewer.scope.cycleId && !options.noCycle) throw new HttpError(409, "Create a project cycle first");
    const { status = 200, data = {} } = await run(viewer, await readBody(request, schema));
    return Response.json(data, { status });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>) {
  const body = schema.safeParse(await request.json().catch(() => undefined));
  if (!body.success) throw new HttpError(400, "Invalid request");
  return body.data;
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  throw error;
}
