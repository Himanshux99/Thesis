import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { homeFor } from "@/modules/auth/page-viewer";
import type { Role } from "@/modules/auth/guard";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  redirect(session ? homeFor(session.user.role as Role) : "/login");
}
