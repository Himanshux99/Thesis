import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Empty is fine for `generate`; migrate commands fail loudly without a URL.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
