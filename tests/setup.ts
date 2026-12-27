import { useTestDatabase } from "./env";

useTestDatabase();
process.env.BETTER_AUTH_SECRET ||= "test-only-secret-test-only-secret";
process.env.BETTER_AUTH_URL = "http://localhost:3000";
