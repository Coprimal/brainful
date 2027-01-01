// `BRAINFUL_STATE=<folder> pnpm scale:fill --published 100|300`: fills a scratch
// database, made with `pnpm db:local`, with the levels and players of
// synthetic.ts, dated today. `--due` makes the next request for the living
// difficulty work it out again. Only while no server uses the database, and
// only ever a local one: nothing here knows of a database at Cloudflare.
import { existsSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { readD1Migrations } from "@cloudflare/vitest-plugin";
import { utcDay } from "../../src/core/day.ts";
import { GENERATED_FROM } from "../../src/core/level-id.ts";
import { insertLevel, refresh } from "../../src/core/level-rows.ts";
import { readLevelFiles } from "../level-files.ts";
import { ROOT, withLocalDb } from "../local-db.ts";
import {
  catalogue,
  counts,
  players,
  type SyntheticLevel,
  serverList,
} from "./synthetic.ts";

const USAGE = `Usage:
  BRAINFUL_STATE=<folder> pnpm scale:fill --published 100|300 [--due]
  BRAINFUL_STATE=<folder> pnpm scale:fill --due`;

/** How the folder of every scratch database starts. */
const SCRATCH = "/Volumes/Thi2TB/brainful-levels/d1-scale-";

/** Levels in one call to the database, as in `pnpm levels:load`. */
const CHUNK = 25;
/** Other rows in one statement: D1 takes no text above 2 MB. */
const ROWS = 1000;

type D1 = Parameters<Parameters<typeof withLocalDb>[0]>[0];

function usageError(msg: string): never {
  console.error(`scale:fill: ${msg}\n\n${USAGE}`);
  process.exit(2);
}

function options() {
  try {
    const { values } = parseArgs({
      options: {
        published: { type: "string" },
        due: { type: "boolean", default: false },
      },
    });
    const { published, due } = values;
    if (published === undefined && !due) {
      throw new Error("expected --published or --due");
    }
    if (published !== undefined && !["100", "300"].includes(published)) {
      throw new Error("--published takes 100 or 300");
    }
    return { published: Number(published ?? 0), due };
  } catch (e) {
    return usageError((e as Error).message);
  }
}

/** Without BRAINFUL_STATE, local-db.ts would open the usual database. */
function checkState() {
  const state = process.env.BRAINFUL_STATE;
  if (!state?.trim()) usageError("BRAINFUL_STATE is not set");
  const folder = resolve(state);
  if (!folder.startsWith(SCRATCH)) {
    usageError(`BRAINFUL_STATE must be ${SCRATCH}<name>, not ${folder}`);
  }
  // Opening a database that is not there would make it.
  if (!existsSync(folder)) {
    usageError(`no database in ${folder}: run pnpm db:local for it first`);
  }
  // A link may lead to another database; `v3` in it is what local-db.ts opens.
  for (const path of [folder, join(folder, "v3")]) {
    if (!existsSync(path)) continue;
    const real = realpathSync(path);
    if (!real.startsWith(SCRATCH)) {
      usageError(
        `BRAINFUL_STATE must be ${SCRATCH}<name>, but ${path} is ${real}`,
      );
    }
  }
}

async function checkMigrations(db: D1) {
  const table = await db
    .prepare("SELECT 1 FROM sqlite_master WHERE name = 'd1_migrations'")
    .first();
  const { results } = table
    ? await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>()
    : { results: [] };
  const applied = new Set(results.map((r) => r.name));
  const missing = (await readD1Migrations(join(ROOT, "migrations"))).filter(
    (m) => !applied.has(m.name),
  );
  if (missing.length > 0) {
    throw new Error(
      `${missing.length} migration(s) not applied: run pnpm db:local first`,
    );
  }
}

/** All rows into the reserve, then the type's first ones out on their days. */
async function writeLevels(
  db: D1,
  rows: readonly SyntheticLevel[],
  out: readonly SyntheticLevel[],
) {
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.batch(
      rows
        .slice(i, i + CHUNK)
        .map(insertLevel)
        .map(({ sql, params }) => db.prepare(sql).bind(...params)),
    );
  }
  for (const type of new Set(rows.map((l) => l.type))) {
    const ofType = out.filter((l) => l.type === type);
    const releases = [...new Set(ofType.map((l) => l.added))].map((added) => {
      const nos = ofType.filter((l) => l.added === added).map((l) => l.no);
      // Bounded on both sides: a published row refuses every update.
      return db
        .prepare(
          "UPDATE levels SET added = ? WHERE type = ? AND no > ? AND no <= ?",
        )
        .bind(added, type, Math.min(...nos) - 1, Math.max(...nos));
    });
    await db.batch([
      ...releases,
      ...refresh(type).map(({ sql, params }) =>
        db.prepare(sql).bind(...params),
      ),
    ]);
  }
}

/** Statements that add the rows to the table, whose columns are their keys. */
function insert(db: D1, table: string, rows: readonly object[]) {
  const columns = Object.keys(rows[0] ?? {});
  const values = columns.map((c) => `value->>'${c}'`);
  const sql = `INSERT INTO ${table} (${columns}) SELECT ${values} FROM json_each(?)`;
  return Array.from({ length: Math.ceil(rows.length / ROWS) }, (_, i) =>
    db.prepare(sql).bind(JSON.stringify(rows.slice(i * ROWS, (i + 1) * ROWS))),
  );
}

/** Fills the database, and says what it holds then. */
async function fill(db: D1, published: number): Promise<string> {
  if (await db.prepare("SELECT 1 FROM levels LIMIT 1").first()) {
    throw new Error("the database has levels already: make a new one");
  }
  const day = utcDay(Date.now());
  // Stamped levels only: one without a day is not published yet.
  const made = readLevelFiles(ROOT).flatMap(({ file }) =>
    file.no === undefined || file.added === undefined
      ? []
      : [{ ...file, no: file.no, added: file.added }],
  );
  const rows = catalogue({ day, made });
  const out = rows.filter((l) => l.no < GENERATED_FROM + published);
  const levels = serverList({ made, rows: out });

  await writeLevels(db, rows, out);
  await db.batch(insert(db, "level_counts", counts({ levels })));
  // The marker comes last: a database that has it is complete.
  for (const { id, rows: tables } of players({ day, levels })) {
    await db.batch(
      Object.entries(tables).flatMap(([table, own]) => {
        const key = table === "players" ? "id" : "player_id";
        return insert(
          db,
          table,
          own.map((row) => ({ [key]: id, ...row })),
        );
      }),
    );
  }

  const count = (of: string) =>
    db.prepare(`SELECT count(${of}) AS n FROM levels`).first<number>("n");
  const people = await db
    .prepare("SELECT count(*) AS n FROM players")
    .first<number>("n");
  return `${await count("*")} levels (${await count("added")} published), ${people} players, day ${day}`;
}

const { published, due } = options();
checkState();
await withLocalDb(async (db) => {
  await checkMigrations(db);
  const filled = published > 0 ? await fill(db, published) : undefined;
  if (due) {
    await db.prepare("UPDATE level_fits SET at = 0 WHERE type = ''").run();
    console.log("scale:fill: refit due");
  }
  if (filled) console.log(`scale:fill: ${filled}`);
}).catch((e: unknown) => {
  console.error(`scale:fill: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
