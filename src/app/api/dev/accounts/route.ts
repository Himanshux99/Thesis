import { db } from "@/lib/db";
import { auth } from "@/lib/auth";

// Lists accounts and signs in as one with a shared password. 404 outside `next dev` unless ACCOUNT_SWITCHER is "on".
// shortcut: no login check, anyone with the URL can use it while on; turn it off before real students use the site.
const off = () => process.env.NODE_ENV !== "development" && process.env.ACCOUNT_SWITCHER !== "on";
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
