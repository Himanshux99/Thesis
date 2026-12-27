import "dotenv/config";

const schemaOf = (url: string) => new URL(url).searchParams.get("schema") ?? "public";

// Points the process at the test database, or refuses to run.
export function useTestDatabase() {
  const test = process.env.TEST_DATABASE_URL;
  if (!test) throw new Error("TEST_DATABASE_URL is not set (see .env.example)");
  if (process.env.TEST_DB_ACTIVE) return; // a parent process already checked and switched
  // Compared by schema name: one database is reachable under several host names.
  const app = process.env.DATABASE_URL ? schemaOf(process.env.DATABASE_URL) : "public";
  if (schemaOf(test) === app || schemaOf(test) === "public") {
    throw new Error(`Refusing to run: TEST_DATABASE_URL needs its own ?schema=, not "${schemaOf(test)}"`);
  }
  process.env.DATABASE_URL = test;
  process.env.TEST_DB_ACTIVE = "1";
}
