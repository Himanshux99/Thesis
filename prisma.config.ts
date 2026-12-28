import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Empty is fine for `generate`; migrate commands fail loudly without a URL.
  // The app uses Supabase's transaction pooler (6543); migrations need a session, on 5432.
  datasource: { url: (process.env.DATABASE_URL ?? "").replace(":6543/", ":5432/") },
});
