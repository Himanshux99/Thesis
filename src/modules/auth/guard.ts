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

export class PasswordChangeNeeded extends HttpError {
  constructor() {
    super(403, "Set your own password first");
  }
}

// The batches (cycles) a person may open. Staff see their department's; students their own, now and before.
async function batchesFor({ id, role, cycleId, departmentId }: { id: string; role: Role; cycleId?: string | null; departmentId: string }) {
  const list = (where: Prisma.CycleWhereInput) =>
    db.cycle.findMany({ where, select: { id: true, name: true, active: true }, orderBy: [{ active: "desc" }, { name: "asc" }] });
  if (role === "student") return list({ OR: [{ id: cycleId ?? "" }, { past: { some: { userId: id } } }] });
  if (role === "super_admin") return list({ departmentId });
  const mine = await list({
    departmentId,
    OR: [
      { mentors: { some: { mentorId: id } } },
      { teams: { some: { requests: { some: { mentorId: id, status: { in: ["pending", "accepted"] } } } } } },
    ],
  });
  return mine.length ? mine : list({ departmentId, active: true });
}

// Who is asking, and the department and batch everything they touch must belong to.
export async function getViewer(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session) throw new HttpError(401, "Please log in");
  const { id, role, cycleId, departmentId } = session.user;
  const [user, batches] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id } }),
    batchesFor({ id, role: role as Role, cycleId, departmentId: departmentId! }),
  ]);
  if (user.disabledAt) throw new HttpError(401, "This account is disabled");
  if (user.mustChangePassword) throw new PasswordChangeNeeded();
  // The switcher's cookie only picks among batches this person may see.
  const chosen = headers.get("cookie")?.match(/(?:^|;\s*)batch=([^;]+)/)?.[1];
  const current = user.role === "student" ? batches.find((b) => b.id === user.cycleId) : batches[0];
  const cycle = batches.find((b) => b.id === chosen) ?? current;
  // An admin of a new department gets in without one, to create it.
  if (!cycle && user.role !== "super_admin") throw new HttpError(409, user.role === "student" ? "Your account is not in a batch. Ask your admin" : "Your department has no open batch");
  return {
    user,
    batches,
    scope: { cycleId: cycle?.id ?? "", departmentId: user.departmentId },
    // A closed batch, or a student's earlier one, can be read but not changed.
    readOnly: !!cycle && (!cycle.active || (user.role === "student" && cycle.id !== user.cycleId)),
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
  // `reads`: allowed while viewing a closed batch. `noCycle`: works before the first batch exists.
  // `onTeam`: acts on one team, whose own batch decides for staff (`assertCurrent`), not the one on screen.
  options: { reads?: boolean; noCycle?: boolean; onTeam?: boolean } = {},
) {
  try {
    const viewer = await getViewer(request.headers);
    if (![role].flat().some((r) => hasRole(viewer.user, r))) throw new HttpError(403, "You are not allowed to do this");
    // A page drawn for one batch must not write into another picked since, say in a second tab.
    const drawn = request.headers.get("x-batch");
    if (drawn && drawn !== viewer.scope.cycleId) throw new HttpError(409, "You switched batches. Reload the page");
    const teamDecides = options.onTeam && viewer.user.role !== "student";
    if (viewer.readOnly && !options.reads && !teamDecides) throw new HttpError(409, "This batch is closed");
    if (!viewer.scope.cycleId && !options.noCycle) throw new HttpError(409, "Create a batch first");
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
