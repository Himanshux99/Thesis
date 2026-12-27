import { db } from "@/lib/db";
import { auth } from "@/lib/auth";

// Dev only: lists accounts and signs in as one with the seed password. 404 everywhere else.
const off = () => process.env.NODE_ENV !== "development";
const notFound = () => new Response(null, { status: 404 });

export async function GET() {
  if (off()) return notFound();
  const users = await db.user.findMany({
    where: { disabledAt: null },
    select: { email: true, name: true, role: true },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    take: 200,
  });
  return Response.json(users);
}

export async function POST(request: Request) {
  // JSON only, so another site cannot post here without a preflight.
  if (off() || !request.headers.get("content-type")?.startsWith("application/json")) return notFound();
  const { email } = await request.json();
  const signIn = (password = "") => auth.api.signInEmail({ body: { email: String(email), password }, asResponse: true });
  // Faculty accounts have their own password.
  const seeded = await signIn(process.env.SEED_PASSWORD);
  return seeded.ok || !process.env.FACULTY_PASSWORD ? seeded : signIn(process.env.FACULTY_PASSWORD);
}
