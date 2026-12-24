// What the IQ tests of the local D1 of `pnpm dev` say, to set the reference
// point (SCALE in src/core/iq.ts) and the time limits (`exam.seconds` of each
// type) by. Reads only. Run as `pnpm iq:report` for all players but the fake
// ones of `pnpm db:seed`, whose times are invented; `--fake` takes only those,
// to try this script, and `--player <nickname>` only that player.
import { parseArgs } from "node:util";
import { MODEL, type Outcome } from "../src/core/iq.ts";
import { DIFFICULTY_ORDER, type Difficulty } from "../src/core/level.ts";
import { levelType, registry } from "../src/core/registry.ts";
import { readLevelFiles } from "./level-files.ts";
import { ROOT, withLocalDb } from "./local-db.ts";

/** Fewer first tests than this are no reference point. */
const ENOUGH = 100;

type Puzzle = {
  type: string;
  label: Difficulty;
  limitS: number;
  /** Null while it is running. */
  outcome: Outcome | null;
  durationMs: number | null;
};
type Solve = { levelId: string; durationMs: number; hinted: number };
/** A type and label, with what was played of it. */
type Group = {
  type: string;
  label: Difficulty;
  puzzles: Puzzle[];
  solves: Solve[];
};

function fail(message: string): never {
  console.error(`iq:report: ${message}`);
  console.error("usage: pnpm iq:report [--fake | --player <nickname>]");
  process.exit(1);
}

function readFlags(): { fake?: boolean; player?: string } {
  try {
    const { values } = parseArgs({
      options: { fake: { type: "boolean" }, player: { type: "string" } },
    });
    if (values.fake && values.player !== undefined) {
      return fail("--fake and --player do not go together");
    }
    return values;
  } catch (e) {
    return fail((e as Error).message);
  }
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** The mean and the sample standard deviation, "-" where there is none. */
function spread(list: readonly number[]): [mean: string, sd: string] {
  const n = list.length;
  const mean = sum(list) / n;
  const sd = Math.sqrt(sum(list.map((x) => (x - mean) ** 2)) / (n - 1));
  return [n > 0 ? mean.toFixed(3) : "-", n > 1 ? sd.toFixed(3) : "-"];
}

/** The usual time, in whole seconds: the median. */
function usual(times: readonly number[]): string {
  if (times.length === 0) return "-";
  const sorted = [...times].sort((a, b) => a - b);
  const half = sorted.length / 2;
  const middle = sorted.slice(Math.ceil(half) - 1, Math.floor(half) + 1);
  return String(Math.round(sum(middle) / middle.length / 1000));
}

/** Aligned columns: the first `left` ones to the left, the others right. */
function print(rows: readonly string[][], left: number) {
  const widths = rows[0].map((_, i) =>
    Math.max(...rows.map((row) => row[i].length)),
  );
  for (const row of rows) {
    const cells = row.map((cell, i) =>
      i < left ? cell.padEnd(widths[i]) : cell.padStart(widths[i]),
    );
    console.log(cells.join("  ").trimEnd());
  }
}

/** By type and label, in play order; normal play only of the test's types. */
function groupsOf(puzzles: Puzzle[], solves: Solve[]): Group[] {
  const groups = new Map<string, Group>();
  const groupOf = (type: string, label: Difficulty) => {
    const key = `${type} ${label}`;
    const group = groups.get(key) ?? { type, label, puzzles: [], solves: [] };
    groups.set(key, group);
    return group;
  };
  for (const p of puzzles) groupOf(p.type, p.label).puzzles.push(p);
  const levels = new Map(
    readLevelFiles(ROOT).map(({ file }) => [file.id, file]),
  );
  for (const solve of solves) {
    const level = levels.get(solve.levelId);
    if (!level || !levelType(level.type)?.exam) continue;
    groupOf(level.type, level.difficulty).solves.push(solve);
  }
  const types = Object.keys(registry);
  return [...groups.values()].sort(
    (a, b) =>
      types.indexOf(a.type) - types.indexOf(b.type) ||
      DIFFICULTY_ORDER[a.label] - DIFFICULTY_ORDER[b.label],
  );
}

/** Those the puzzles had, or the type's present one when none was met. */
function limitsOf({ type, label, puzzles }: Group): string {
  if (puzzles.length === 0) {
    const seconds = levelType(type)?.exam?.seconds;
    return String(seconds?.[DIFFICULTY_ORDER[label]] ?? "-");
  }
  const limits = new Set(puzzles.map((p) => p.limitS));
  return [...limits].sort((a, b) => a - b).join("/");
}

function rowOf(group: Group): string[] {
  const { type, label, puzzles, solves } = group;
  const closed = puzzles.filter((p) => p.outcome !== null);
  const solved = closed.filter((p) => p.outcome !== 0);
  const unsolved = closed.filter((p) => p.outcome === 0);
  // Only a time-up has exactly the limit's time (src/worker/iq.ts).
  const ranOut = unsolved.filter((p) => p.durationMs === p.limitS * 1000);
  const plain = solves.filter((s) => s.hinted === 0);
  return [
    type,
    label,
    limitsOf(group),
    String(puzzles.length),
    closed.length > 0
      ? `${Math.round((100 * solved.length) / closed.length)}%`
      : "-",
    usual(solved.map((p) => p.durationMs ?? 0)),
    String(ranOut.length),
    String(unsolved.length - ranOut.length),
    String(solves.length),
    String(solves.length - plain.length),
    usual(plain.map((s) => s.durationMs)),
  ];
}

const flags = readFlags();

await withLocalDb(async (db) => {
  let who = `player_id ${flags.fake ? "" : "NOT "}GLOB 'fake-*'`;
  const args: string[] = [];
  if (flags.player !== undefined) {
    const { results } = await db
      .prepare("SELECT id FROM players WHERE nickname = ?")
      .bind(flags.player)
      .all<{ id: string }>();
    if (results.length !== 1) {
      console.error(
        `iq:report: ${results.length || "no"} players have this nickname`,
      );
      process.exitCode = 1; // no exit here: the database is still open
      return;
    }
    who = "player_id = ?";
    args.push(results[0].id);
  }

  const { results: firsts } = await db
    .prepare(
      // The first one of all, and only then whether it is of use.
      `SELECT theta FROM (
         SELECT id, size, theta, model, row_number() OVER (
           PARTITION BY player_id ORDER BY finished_at, created_at) AS nth
         FROM iq_tests WHERE finished_at IS NOT NULL AND ${who}) t
       WHERE nth = 1 AND model = ? AND size =
         (SELECT count(started_at) FROM iq_puzzles WHERE test_id = t.id)`,
    )
    .bind(...args, MODEL)
    .all<{ theta: number }>();
  const { results: puzzles } = await db
    .prepare(
      `SELECT type, label, limit_s AS limitS, outcome,
         duration_ms AS durationMs
       FROM iq_puzzles WHERE started_at IS NOT NULL
         AND test_id IN (SELECT id FROM iq_tests WHERE ${who})`,
    )
    .bind(...args)
    .all<Puzzle>();
  const { results: solves } = await db
    .prepare(
      `SELECT level_id AS levelId, duration_ms AS durationMs, hinted
       FROM solves WHERE ${who}`,
    )
    .bind(...args)
    .all<Solve>();

  console.log(`First tests, all puzzles started, of scoring model ${MODEL}\n`);
  const few = firsts.length < ENOUGH ? `too few (under ${ENOUGH})` : "";
  const thetas = firsts.map((t) => t.theta);
  print(
    [
      ["tests", "mean", "sd", ""],
      [String(thetas.length), ...spread(thetas), few],
    ],
    0,
  );

  console.log("\nPuzzles of all tests, and first solves of normal play\n");
  print(
    [
      [
        "type",
        "label",
        "limit",
        "met",
        "solved",
        "time",
        "ran out",
        "skipped or wrong",
        "normal play",
        "hinted",
        "normal time",
      ],
      ...groupsOf(puzzles, solves).map(rowOf),
    ],
    2,
  );
  console.log(`
limit, time: seconds. time is the median: of the solved puzzles, and of the
first solves of normal play without a hint. limit is the present one where no
puzzle was met. skipped or wrong: closed unsolved with time left.`);
});
