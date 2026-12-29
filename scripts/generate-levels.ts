// `pnpm levels:generate <type>`: makes new levels of one type and a report
// about them, in a folder of the external disk that `pnpm levels:load` takes.
// level-generator.ts does the making; nothing is written before all levels
// have passed its checks.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { LevelSource } from "../src/core/level.ts";
import { generators } from "./generators/index.ts";
import { makeBatch } from "./level-generator.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DISK = "/Volumes/Thi2TB";
/** All runs go here: they are too big for the repository and the Mac's disk. */
const RUNS = join(DISK, "brainful-levels");
const COUNT = 300;
const START = 1;

const USAGE = `Usage:
  pnpm levels:generate <type> --run <name> --seed <seed> [--count <n>]
    [--start <n>] [--known <run name>]...

Makes <n> levels (${COUNT}) with the ids gen-<type>-<4 digits> from --start on
(${START}), in ${RUNS}/<name>. The same seed gives the same
levels. --known names an earlier run whose boards must not come again. A run
name has lower-case letters, digits and "-", at most 41 of them.
Types: ${Object.keys(generators).join(", ")}`;

function usageError(msg: string): never {
  console.error(`levels:generate: ${msg}\n\n${USAGE}`);
  process.exit(2);
}

function options() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        run: { type: "string" },
        seed: { type: "string" },
        count: { type: "string", default: String(COUNT) },
        start: { type: "string", default: String(START) },
        known: { type: "string", multiple: true, default: [] },
      },
    });
    if (positionals.length !== 1) throw new Error("expected one type");
    const { run, seed, count, start, known } = values;
    if (run === undefined) throw new Error("--run is missing");
    // Never a path: a run must not land outside RUNS.
    for (const name of [run, ...known]) {
      if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(name)) {
        throw new Error(`"${name}" is not a run name`);
      }
    }
    // Also an empty one, from a variable that is not set.
    if (!seed) throw new Error("--seed is missing");
    for (const n of [count, start]) {
      if (!/^[1-9]\d{0,3}$/.test(n)) {
        throw new Error("--count and --start take a whole number, 1 to 9999");
      }
    }
    const [type] = positionals;
    return { type, run, seed, count: +count, start: +start, known };
  } catch (e) {
    return usageError((e as Error).message);
  }
}

/** The levels of a folder, in the order of their file names. */
const readLevels = (dir: string): LevelSource[] =>
  readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => {
      try {
        const raw: unknown = JSON.parse(readFileSync(join(dir, name), "utf8"));
        return LevelSource.parse(raw);
      } catch (e) {
        throw new Error(`${join(dir, name)}: ${(e as Error).message}`);
      }
    });

function generate(): void {
  const { type, run, seed, count, start, known } = options();
  if (!Object.hasOwn(generators, type)) {
    usageError(`no generator for type "${type}"`);
  }
  // Without the disk its folder is missing, or an empty one on the Mac's own.
  const disk = statSync(DISK, { throwIfNoEntry: false });
  if (!disk || disk.dev === statSync("/").dev) {
    throw new Error(`the SSD is not mounted at ${DISK}`);
  }
  const levelsOf = (name: string) => join(RUNS, name, "levels", type);
  const dir = levelsOf(run);
  if (existsSync(dir)) usageError(`run "${run}" already has levels of ${type}`);

  const handMade = readLevels(join(ROOT, "levels", type));
  const earlier = known.flatMap((name) => {
    const levels = existsSync(levelsOf(name)) ? readLevels(levelsOf(name)) : [];
    if (levels.length > 0) return levels;
    return usageError(`run "${name}" has no levels of ${type}`);
  });
  const taken = earlier.find(({ id }) => {
    const n = Number(id.slice(-4));
    return n >= start && n < start + count;
  });
  if (taken) {
    usageError(`a known run has ${taken.id} already: take another --start`);
  }

  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
  const changes = git("status", "--porcelain") === "" ? "" : " + changes";
  const commit = git("rev-parse", "HEAD") + changes;
  const from = performance.now();
  const { files, report, summary } = makeBatch({
    type,
    generator: generators[type](),
    seed,
    count,
    start,
    handMade,
    known: earlier.map((level) => level.data),
  });
  const minutes = (performance.now() - from) / 60_000;

  mkdirSync(dir, { recursive: true });
  for (const file of files) {
    const text = `${JSON.stringify(file, null, 2)}\n`;
    writeFileSync(join(dir, `${file.id}.json`), text);
  }
  writeFileSync(
    join(RUNS, run, `report-${type}.md`),
    report({ commit, boardsAMinute: Math.round(count / minutes) }),
  );
  console.log(summary);
}

try {
  generate();
} catch (e) {
  console.error(`levels:generate: ${e instanceof Error ? e.message : e}`);
  process.exitCode = 1;
}
