import { applyD1Migrations, type D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Applies migrations/ (read in vite.config.ts) to the test D1 before each
// worker test file; already applied ones are skipped.
const { TEST_MIGRATIONS } = env as unknown as {
  TEST_MIGRATIONS: D1Migration[];
};
await applyD1Migrations(env.DB, TEST_MIGRATIONS);
