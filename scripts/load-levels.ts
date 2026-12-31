// `pnpm levels:load <folder>`: puts generated levels into the database, all as
// reserve, and with `--publish <n>` releases the first n of each type that has
// none out yet. Local by default (local-db.ts), `--remote <database-id>` for
// one at Cloudflare. Nothing is written unless every file is fine, and a load
// that stopped half way can simply run again.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { utcDay } from "../src/core/day.ts";
import { LevelSource } from "../src/core/level.ts";
import { insertLevel, publish, refresh } from "../src/core/level-rows.ts";
import { levelType } from "../src/core/registry.ts";
import { checkLevel, issues } from "./check-level.ts";
import { boardHash, type EarlierRow, planBatch } from "./level-batch.ts";
import { DATABASE_ID, type Db, withDb } from "./level-db.ts";
import { readLevelFiles } from "./level-files.ts";
import { ROOT } from "./local-db.ts";

const USAGE = `Usage:
  pnpm levels:load <folder> [--publish <n>] [--remote <database-id>] [--dry-run]

Loads <folder>/levels/<type>/gen-<type>-<4 digits>.json. A file has an
\`effort\` and no \`no\`, \`added\` or \`hints\`. Its \`difficulty\` can only be
"superhard"; without one, its band comes from its \`effort\`.`;

/** Rows in one call to the database. */
const CHUNK = 25;

function usageError(msg: string): never {
  console.error(`levels:load: ${msg}\n\n${USAGE}`);
  process.exit(2);
}

function options() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        publish: { type: "string" },
        remote: { type: "string" },
        "dry-run": { type: "boolean", default: false },
      },
    });
    if (positionals.length !== 1) throw new Error("expected one folder");
    const count = values.publish;
    if (count !== undefined && !/^[1-9]\d{0,5}$/.test(count)) {
      throw new Error("--publish takes a whole number from 1 up");
    }
    // Also an empty one, from a variable that is not set: never the local
    // database instead.
    if (values.remote !== undefined && !DATABASE_ID.test(values.remote)) {
      throw new Error("--remote takes the ID of a database (a UUID)");
    }
    return {
      folder: positionals[0],
      count: Number(count ?? 0),
      remote: values.remote,
      dryRun: values["dry-run"],
    };
  } catch (e) {
    return usageError((e as Error).message);
  }
}

// ---- files -----------------------------------------------------------------

/**
 * What a generator may write: the loader sets the number, the day and the band,
 * but for a level that its generator marks as super hard.
 */
const GeneratedFile = z.strictObject({
  ...LevelSource.omit({
    no: true,
    added: true,
    hints: true,
  }).required({ effort: true }).shape,
  difficulty: z.literal("superhard").optional(),
});
type Loaded = {
  path: string;
  raw: unknown;
  file: z.infer<typeof GeneratedFile>;
};

/** The levels below `folder` by type, and what is wrong with the files. */
function readFolder(folder: string) {
  const byType = new Map<string, Loaded[]>();
  const problems: string[] = [];
  const entries = readdirSync(join(folder, "levels"), {
    recursive: true,
    withFileTypes: true,
  });
  const paths = entries
    .filter((d) => !d.isDirectory() && (!d.isFile() || /\.json$/.test(d.name)))
    .map((d) => ({ at: join(d.parentPath, d.name), regular: d.isFile() }))
    .sort((a, b) => (a.at < b.at ? -1 : 1));
  for (const { at, regular } of paths) {
    const path = relative(folder, at).split(sep).join("/");
    const fail = (msg: string) => problems.push(`${path}: ${msg}`);
    if (!regular) {
      fail("not a regular file");
      continue;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(at, "utf8"));
    } catch {
      fail("not valid JSON");
      continue;
    }
    const parsed = GeneratedFile.safeParse(raw);
    if (!parsed.success) {
      fail(issues(parsed.error));
      continue;
    }
    const file = parsed.data;
    const { id, type } = file;
    const data = levelType(type)?.schema.safeParse(file.data);
    // The path carries the ID, so no two files share one.
    if (path !== `levels/${type}/${id}.json`) {
      fail(`its type and id say it belongs at levels/${type}/${id}.json`);
    } else if (!data) {
      fail(`unknown level type "${type}"`);
    } else if (!new RegExp(`^gen-${type}-\\d{4}$`).test(id)) {
      fail(`its id must be gen-${type}- and 4 digits`);
    } else if (!data.success) {
      fail(`data: ${issues(data.error)}`);
    } else {
      const ofType = byType.get(type) ?? [];
      ofType.push({ path, raw, file });
      byType.set(type, ofType);
    }
  }
  return { byType, problems };
}

// ---- load ------------------------------------------------------------------

type Plan = ReturnType<typeof planBatch> & { type: string; released: boolean };

/** Plans one type, prints the plan and adds what is wrong to `problems`. */
async function planType(
  db: Db,
  type: string,
  loaded: readonly Loaded[],
  handMadeKeys: ReadonlyMap<string, string>,
  problems: string[],
): Promise<Plan> {
  // Never the boards: the answer for a whole type has to stay small.
  const earlier = await db.rows<EarlierRow & { added: string | null }>(
    `SELECT id, effort, guess, difficulty, no, key, added
FROM levels WHERE type = ?1`,
    type,
  );
  const batch = planBatch({
    levels: loaded.map((l) => l.file),
    earlier,
    handMadeKeys,
    seed: type,
  });
  const { rows, skipped, refused } = batch;
  const count = (band: string) =>
    rows.filter((row) => row.difficulty === band).length;
  const supers = count("superhard");
  const fourth = supers > 0 ? `, ${supers} superhard` : "";
  const numbers =
    rows.length > 0 ? `, no ${rows[0].no} to ${rows[rows.length - 1].no}` : "";
  console.log(
    `${type}: ${rows.length} new (${count("easy")} easy, ${count("medium")} medium, ${count("hard")} hard${fourth})${numbers}; ${skipped.length} skipped, ${refused.length} refused`,
  );
  if (skipped.length > 0) console.log(`  skipped: ${skipped.join(", ")}`);

  const bands = new Map(rows.map((row) => [row.id, row.difficulty]));
  const reasons = new Map(refused.map((r) => [r.id, r.reason]));
  for (const { path, raw, file } of loaded) {
    const reason = reasons.get(file.id);
    if (reason !== undefined) problems.push(`${path}: refused, ${reason}`);
    const difficulty = bands.get(file.id);
    if (difficulty === undefined) continue;
    for (const { rule, msg } of checkLevel({ ...file, difficulty }, raw)) {
      problems.push(`${path}: [${rule}] ${msg}`);
    }
  }
  return { ...batch, type, released: earlier.some((row) => row.added) };
}

/** Writes one type; gives how many levels it released. */
async function writeType(
  db: Db,
  { type, rows, released }: Plan,
  count: number,
): Promise<number> {
  // In the order of `no`, so a load that stops leaves no hole.
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.run(rows.slice(i, i + CHUNK).map(insertLevel));
  }
  if (count === 0 || released) {
    await db.run(refresh(type));
    return 0;
  }
  const today = utcDay(Date.now());
  await db.run(publish(type, today, count));
  const [out] = await db.rows<{ n: number }>(
    "SELECT count(*) AS n FROM levels WHERE type = ?1 AND added IS NOT NULL",
    type,
  );
  if (out.n === 0) {
    console.error(
      `${type}: nothing published, ${today} is no longer the database's day: run it again`,
    );
    process.exitCode = 1;
  }
  return out.n;
}

function stop(problems: readonly string[]): never {
  for (const problem of problems) console.error(problem);
  throw new Error(`${problems.length} problem(s), nothing written`);
}

async function load(): Promise<void> {
  const { folder, count, remote, dryRun } = options();
  if (!existsSync(join(folder, "levels"))) {
    throw new Error(`${folder} has no levels/`);
  }
  const { byType, problems } = readFolder(folder);
  if (problems.length > 0) stop(problems);
  if (byType.size === 0) throw new Error(`${folder}/levels has no level files`);
  const handMadeKeys = new Map(
    readLevelFiles(ROOT).flatMap(({ file }) => {
      const key = boardHash(file.type, file.data);
      return key ? [[key, file.id] as const] : [];
    }),
  );

  await withDb(remote, async (db) => {
    const plans: Plan[] = [];
    for (const [type, loaded] of byType) {
      plans.push(await planType(db, type, loaded, handMadeKeys, problems));
    }
    if (problems.length > 0) stop(problems);
    if (dryRun) {
      console.log("levels:load: dry run, nothing written");
      return;
    }
    let published = 0;
    for (const plan of plans) published += await writeType(db, plan, count);
    const written = plans.reduce((sum, p) => sum + p.rows.length, 0);
    const skipped = plans.reduce((sum, p) => sum + p.skipped.length, 0);
    const parts = [
      ...(skipped > 0 ? [`${skipped} skipped`] : []),
      written + published > 0
        ? `${written} written, ${published} published`
        : "nothing written",
    ];
    console.log(`levels:load: ${parts.join(", ")}`);
  });
}

await load().catch((e: unknown) => {
  console.error(`levels:load: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
});
