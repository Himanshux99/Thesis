import { defineConfig, devices } from "@playwright/test";
import { useTestDatabase } from "./tests/env";
import { fakeStorageEnv } from "./tests/fake-storage";

useTestDatabase();
fakeStorageEnv(3199);
process.env.BETTER_AUTH_SECRET ||= "test-only-secret-test-only-secret";
process.env.BETTER_AUTH_URL = "http://localhost:3100";

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  workers: 1, // the database is remote; flows in parallel run past the timeout
  expect: { timeout: 20_000 },
  globalSetup: "./tests/global-setup.ts",
  // Phone width, since every page must work there.
  use: { ...devices["Pixel 7"], baseURL: "http://localhost:3100", actionTimeout: 20_000 },
  webServer: { command: "npm run build && npx next start -p 3100", url: "http://localhost:3100/login", reuseExistingServer: false, timeout: 300_000 },
});
