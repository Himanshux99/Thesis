import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { currentStage, stageUrl } from "./sim";

function create(url: string) {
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

// One client per schema, reused across dev hot reloads so connections do not pile up.
const globalForDb = globalThis as unknown as { dbs?: Map<string, PrismaClient> };
const clients = (globalForDb.dbs ??= new Map());

function client() {
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error("DATABASE_URL is not set");
  const stage = currentStage();
  const url = stage ? stageUrl(base, stage) : base;
  let found = clients.get(url);
  if (!found) clients.set(url, (found = create(url)));
  return found;
}

// Every use picks the client for the request being served.
export const db = new Proxy({} as PrismaClient, {
  get(_, key) {
    const target = client();
    const value = Reflect.get(target, key);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
