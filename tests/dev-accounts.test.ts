import { expect, test, vi } from "vitest";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external.js";
import { currentStage, stageUrl } from "@/lib/sim";
import { GET, POST } from "@/app/api/dev/accounts/route";

test("the dev account switcher does not exist outside next dev by default", async () => {
  vi.stubEnv("ACCOUNT_SWITCHER", ""); // .env may turn it on
  const post = new Request("http://localhost/api/dev/accounts", { method: "POST", headers: { "content-type": "application/json" }, body: '{"email":"admin@vit.edu.in"}' });
  expect((await GET()).status).toBe(404);
  expect((await POST(post)).status).toBe(404);
});

test("ACCOUNT_SWITCHER=on turns it on", async () => {
  vi.stubEnv("ACCOUNT_SWITCHER", "on");
  expect((await GET()).status).toBe(200);
  vi.unstubAllEnvs();
});

test("the sim cookie picks a testing copy only while the switcher is on", () => {
  const ask = (value: string) => {
    vi.spyOn(workUnitAsyncStorage, "getStore").mockReturnValue({ type: "request", cookies: new Map([["sim", { value }]]) } as never);
    return currentStage();
  };
  vi.stubEnv("ACCOUNT_SWITCHER", "");
  expect(ask("review1")).toBeNull();
  vi.stubEnv("ACCOUNT_SWITCHER", "on");
  expect(ask("review1")).toBe("review1");
  expect(ask("public")).toBeNull();
  expect(ask("")).toBeNull();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  expect(new URL(stageUrl("postgresql://u:p@h/db?schema=app", "final")).searchParams.get("schema")).toBe("app_sim_final");
});
