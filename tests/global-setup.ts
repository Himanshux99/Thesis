import { execSync } from "node:child_process";
import { useTestDatabase } from "./env";

export default function setup() {
  useTestDatabase();
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
}
