// Local D1 for `pnpm dev`: applies migrations/*.sql in order (local-db.ts) and
// records each applied file in `d1_migrations`. Run as `pnpm db:local`.
import { join } from "node:path";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { ROOT, withLocalDb } from "./local-db.ts";

// The same table shape as the vitest plugin's applyD1Migrations.
const MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
)`;

await withLocalDb(async (db) => {
  await db.prepare(MIGRATIONS_TABLE).run();
  const rows = (
    await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>()
  ).results;
  const applied = new Set(rows.map((r) => r.name));
  let count = 0;
  for (const m of await readD1Migrations(join(ROOT, "migrations"))) {
    if (applied.has(m.name)) continue;
    // One batch is one transaction: a migration and its record, or nothing.
    await db.batch([
      ...m.queries.map((q) => db.prepare(q)),
      db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(m.name),
    ]);
    console.log(`db:local: applied ${m.name}`);
    count++;
  }
  console.log(`db:local: ${count} applied, ${applied.size} already applied`);
});
