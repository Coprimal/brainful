// Local D1 for `pnpm dev`: applies migrations/*.sql in order to the D1 binding
// of cloudflare.config.ts, simulated by Miniflare in the dev server's persist
// directory, and records each applied file in `d1_migrations`. Needs no
// database ID, network or Cloudflare login. Run as `pnpm db:local`.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadAndParseConfig } from "@cloudflare/config";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { Miniflare } from "miniflare";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CONFIG = join(ROOT, "cloudflare.config.ts");
// vite.config.ts pins the plugin's persistState to .cloudflare/state, and the
// plugin keeps its Miniflare state in `v3/` below it.
const PERSIST = join(ROOT, ".cloudflare", "state", "v3");
// The same table shape as the vitest plugin's applyD1Migrations.
const MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
)`;

function fail(msg: string): never {
  console.error(`db:local: ${msg}`);
  process.exit(1);
}

/** The Worker and its one D1 binding, as `cloudflare` sees them in dev. */
async function loadD1() {
  // A plain import fails (the `cf-worker` import attribute); the loader
  // registers the same module hooks the tools use.
  const { config } = await loadAndParseConfig(CONFIG, {
    mode: "development",
    isPreview: false,
  }).catch((err: unknown) => fail(`cannot parse cloudflare.config.ts: ${err}`));
  const { worker } = config;
  if (!worker) fail("cloudflare.config.ts has no worker");
  const d1 = Object.entries(worker.env ?? {}).flatMap(([binding, value]) =>
    value.type === "d1" ? [{ binding, name: value.name, id: value.id }] : [],
  );
  if (d1.length !== 1) fail(`expected one D1 binding, found ${d1.length}`);
  return { worker, ...d1[0] };
}

async function applyMigrations(): Promise<void> {
  const { worker, binding, name, id } = await loadD1();
  const mf = new Miniflare({
    cf: false, // the fallback request.cf: never fetched from the network
    enableDevRegistry: false,
    resourcePersistencePath: PERSIST,
    workers: [
      {
        config: {
          // The dev server's Worker name and binding: without an `id`,
          // Miniflare names the database after both, so this is its file.
          name: worker.name,
          compatibilityDate: worker.compatibilityDate,
          manifest: {
            mainModule: "index.mjs",
            modules: {
              "index.mjs": { type: "esm", contents: "export default {};" },
            },
          },
          env: { [binding]: { type: "d1", name, id } },
        },
      },
    ],
  });
  try {
    const db = await mf.getD1Database(binding);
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
  } finally {
    await mf.dispose();
  }
}

await applyMigrations();
