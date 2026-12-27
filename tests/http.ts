import { auth } from "@/lib/auth";
import { expect } from "vitest";
import { POST as createTeam } from "@/app/api/teams/route";
import { POST as joinTeam } from "@/app/api/teams/join/route";
import { PASSWORD } from "./world";

export type User = { id: string; email: string };
type Handler = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;

const cookies = new Map<string, string>();

export async function cookieFor(user: User) {
  let cookie = cookies.get(user.id);
  if (!cookie) {
    const response = await auth.api.signInEmail({ body: { email: user.email, password: PASSWORD }, asResponse: true });
    cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    cookies.set(user.id, cookie);
  }
  return cookie;
}

export async function call(handler: Handler, user: User | null, body: unknown = {}, id = "x") {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (user) headers.cookie = await cookieFor(user);
  const request = new Request("http://localhost:3000/api", { method: "POST", headers, body: JSON.stringify(body) });
  const response = await handler(request, { params: Promise.resolve({ id }) });
  return { status: response.status, body: await response.json() };
}

export async function newTeam(leader: User, ...members: User[]) {
  const created = await call(createTeam, leader);
  expect(created.status).toBe(201);
  for (const member of members) {
    expect((await call(joinTeam, member, { code: created.body.code })).status).toBe(200);
  }
  return created.body as { id: string; code: string };
}
