import { expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/dev/accounts/route";

test("the dev account switcher does not exist outside next dev by default", async () => {
  const post = new Request("http://localhost/api/dev/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: '{"email":"admin@vit.edu.in"}' });
  expect((await GET()).status).toBe(404);
  expect((await POST(post)).status).toBe(404);
});

test("ACCOUNT_SWITCHER=on turns it on", async () => {
  vi.stubEnv("ACCOUNT_SWITCHER", "on");
  expect((await GET()).status).toBe(200);
  vi.unstubAllEnvs();
});
