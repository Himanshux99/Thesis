import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function create() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const schema = new URL(url).searchParams.get("schema") ?? "public";
  const isDev = process.env.NODE_ENV === "development";
  return new PrismaClient({
    adapter: new PrismaPg(
      { connectionString: url, max: isDev ? 1 : 5, idleTimeoutMillis: isDev ? 10_000 : 60_000 },
      { schema },
    ),
    // A hosted database adds latency; the 2s default wait is too tight.
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });
}

// Reused across dev hot reloads so connections do not pile up.
const globalForDb = globalThis as unknown as { db?: PrismaClient };
export const db = (globalForDb.db ??= create());
