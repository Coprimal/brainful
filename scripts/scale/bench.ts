// `pnpm scale:bench [--only <row>,...] [--must <row>=<ms>,...]... [--same <file>]
// [--out <file>]`: times every row of rows.ts in node on the made-up site of
// synthetic.ts, with 100 and with 300 published levels of each type, and prints a
// markdown table. Needs no database. `--must`: the most ms that the warm wall
// median of a row may be. `--same`: a table of `--out` with the same digests.
// Exit 1: a row is over its ms, or has another digest. Exit 2: nothing is timed.
//
// Each row and size gets a node process of its own, one after the other, with
// the finished inputs on its stdin: making them already runs the daily picks, so
// a first call after that in the same process would not be a cold one.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { GENERATED_FROM, isGenerated } from "../../src/core/level-id.ts";
import { registry } from "../../src/core/registry.ts";
import { readLevelFiles } from "../level-files.ts";
import {
  DAY,
  type Digest,
  gameOf,
  type Inputs,
  inputName,
  type Player,
  rows,
  SIZES,
  type Size,
} from "./rows.ts";
import {
  catalogue,
  counts,
  players,
  type SyntheticPlayer,
  serverList,
} from "./synthetic.ts";

const USAGE =
  "Usage: pnpm scale:bench [--only <row>,...] [--must <row>=<ms>,...]... [--same <file>] [--out <file>]";
const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const SELF = fileURLToPath(import.meta.url);

// ---- the inputs --------------------------------------------------------------

/** Published levels of each type. */
const publishedAt = (size: Size) => Number(size) / Object.keys(registry).length;

/** What the site reads of a player. */
function playerOf({ rows }: SyntheticPlayer): Player {
  const ledger = rows.ledger
    .map(({ id, kind, amount, reason, level_id, day, at, imported }) => ({
      id,
      kind,
      amount,
      reason,
      levelId: level_id,
      day,
      at,
      imported,
    }))
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const days = rows.day_solves.map(({ day, level_id, imported }) => ({
    day,
    levelId: level_id,
    imported,
  }));
  return {
    solves: Object.fromEntries(
      rows.solves.map((s) => [
        s.level_id,
        { at: s.solved_at, ms: s.duration_ms, hinted: s.hinted === 1 },
      ]),
    ),
    ...gameOf(ledger, days),
    hearts: rows.favorites.map((f) => f.level_id),
    shares: rows.players[0].shares,
    rows: { ledger, days },
  };
}

/** Every input the rows need, by the name `inputName` gives it. */
export function sharedInputs(): Map<string, Inputs[keyof Inputs]> {
  // Stamped levels only: one without a day is not published yet.
  const made = readLevelFiles(ROOT).flatMap(({ file }) =>
    file.no === undefined || file.added === undefined
      ? []
      : [{ ...file, no: file.no, added: file.added }],
  );
  const all = catalogue({ day: DAY, made });
  const inputs = new Map<string, Inputs[keyof Inputs]>();
  const levelsAt = (size: Size) => {
    const end = GENERATED_FROM + publishedAt(size);
    const published = all.filter((l) => l.no < end);
    return serverList({ made, rows: published });
  };
  for (const size of SIZES) {
    const levels = levelsAt(size);
    const generated = levels.filter((l) => isGenerated(l.id));
    const types = [...new Set(generated.map((l) => l.type))];
    const lists = types.map((type) => {
      const list = generated.filter((l) => l.type === type);
      const reserve = all.filter((l) => l.type === type).length - list.length;
      return `${type} 1 ${reserve} ${JSON.stringify(list)}`;
    });
    inputs.set(inputName("levels", size), levels);
    inputs.set(inputName("lists.text", size), [" 1 0 []", ...lists].join("\n"));
    inputs.set(
      inputName("all.text", size),
      JSON.stringify({ version: 1, levels: generated }),
    );
  }
  inputs.set("made", serverList({ made, rows: [] }));

  const [few, many] = SIZES.map(levelsAt);
  const first = new Set(few.map((l) => l.id));
  inputs.set(
    "counts",
    counts({ levels: [...few, ...many.filter((l) => !first.has(l.id))] }).map(
      ({ level_id, starts, solves }) => ({ id: level_id, starts, solves }),
    ),
  );
  const people = players({ day: DAY, levels: few });
  for (const name of ["p30", "p365"]) {
    const player = people.find((p) => p.id === name);
    if (!player) throw new Error(`scale:bench: no player ${name}`);
    inputs.set(name, playerOf(player));
  }
  return inputs;
}

// ---- one row in its own process ----------------------------------------------

const CALLS = 30;
/** A slow row stops here, but never before the fewest calls. */
const LONGEST_MS = 60_000;
const FEWEST = 5;

type Time = { wall: number; cpu: number };
type Result = {
  cold: Time;
  warm: Time;
  calls: number;
  heap: number;
  digest: Digest;
};

const median = (list: readonly number[]) => {
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[half]
    : (sorted[half - 1] + sorted[half]) / 2;
};

/** Times the row on the inputs from stdin; the answer goes to stdout. */
function measure(name: string) {
  const inputs = JSON.parse(readFileSync(0, "utf8")) as Inputs;
  const call = () => {
    const before = process.cpuUsage();
    const start = performance.now();
    const digest = rows[name].run(inputs);
    const wall = performance.now() - start;
    const { user, system } = process.cpuUsage(before);
    return { wall, cpu: (user + system) / 1000, digest };
  };
  const { digest, ...cold } = call();
  const heap = process.memoryUsage().heapUsed;
  const warm: Time[] = [];
  const end = performance.now() + LONGEST_MS;
  while (
    warm.length < CALLS &&
    (warm.length < FEWEST || performance.now() < end)
  ) {
    warm.push(call());
  }
  const result: Result = {
    cold,
    warm: {
      wall: median(warm.map((t) => t.wall)),
      cpu: median(warm.map((t) => t.cpu)),
    },
    calls: warm.length,
    heap,
    digest,
  };
  console.log(JSON.stringify(result));
}

// ---- what is asked of the rows -----------------------------------------------

/** One `<name>=<ms>` of a `--must`; the name may have a "=" too. */
export function limitOf(text: string): { name: string; ms: number } {
  const [, name, ms] = text.match(/^(.+)=(\d+(?:\.\d+)?)$/) ?? [];
  if (!name) throw new Error(`--must takes <name>=<ms>, not "${text}"`);
  return { name, ms: Number(ms) };
}

/** The rows of `names` to run, and the most ms that some of them may take. */
export function chosen(
  names: readonly string[],
  given: { only?: string; must?: string[] },
) {
  const only = given.only?.split(",") ?? names;
  const unknown = only.filter((name) => !names.includes(name));
  if (unknown.length > 0) {
    throw new Error(
      `no row ${unknown.join(", ")}; there are ${names.join(", ")}`,
    );
  }
  const must = given.must?.flatMap((m) => m.split(",")).map(limitOf) ?? [];
  const left = must.filter(({ name }) => !only.includes(name));
  if (left.length > 0) {
    throw new Error(
      `--must names rows that do not run: ${left.map(({ name }) => name).join(", ")}`,
    );
  }
  return { only, must };
}

/** The digests in the lines of a table, by `<row> at <size>`. */
function digestsOf(table: string): Map<string, string> {
  const lines = table.matchAll(/^\| (\S+) \| (\d+) \|.*\| (.*) \|$/gm);
  return new Map(
    [...lines].map(([, name, size, digest]) => [`${name} at ${size}`, digest]),
  );
}

// ---- the table ---------------------------------------------------------------

function options() {
  try {
    const { values } = parseArgs({
      options: {
        only: { type: "string" },
        must: { type: "string", multiple: true },
        same: { type: "string" },
        out: { type: "string" },
      },
    });
    const { only, must } = chosen(Object.keys(rows), values);
    const same =
      values.same === undefined
        ? undefined
        : digestsOf(readFileSync(values.same, "utf8"));
    const isShared = (name: string) =>
      SIZES.some((size) => same?.has(`${name} at ${size}`));
    if (same && !only.some(isShared)) {
      throw new Error(`${values.same} has none of these rows`);
    }
    // Now, not after minutes of timing.
    const out = values.out && resolve(values.out);
    if (out && !existsSync(dirname(out))) {
      throw new Error(`no folder ${dirname(out)}`);
    }
    return { only, must, same, out };
  } catch (e) {
    console.error(`scale:bench: ${(e as Error).message}\n\n${USAGE}`);
    process.exit(2);
  }
}

function bench() {
  const { only, must, same, out } = options();
  const table: string[] = [];
  const problems: string[] = [];
  const say = (line: string) => {
    console.log(line);
    table.push(line);
  };
  const inputs = sharedInputs();
  say(`# scale:bench

Node ${process.version} on ${cpus()[0].model}; the site of ${DAY}. Times in ms: wall (\`performance.now()\`) and cpu (\`process.cpuUsage()\`, with node's own threads). Cold: the first call in a new process. Warm: the median of the next calls. Heap: in use after the cold call, with the inputs.

| row | levels | cold wall | cold cpu | warm wall | warm cpu | warm calls | heap MB | digest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |`);
  for (const name of only) {
    for (const size of SIZES) {
      const input = JSON.stringify(
        Object.fromEntries(
          rows[name].needs.map((need) => [
            need,
            inputs.get(inputName(need, size)),
          ]),
        ),
      );
      const { cold, warm, calls, heap, digest } = JSON.parse(
        execFileSync(process.execPath, [SELF, "--row", name], {
          input,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "inherit"],
        }),
      ) as Result;
      const times = [cold.wall, cold.cpu, warm.wall, warm.cpu].map((ms) =>
        ms.toFixed(3),
      );
      const said = Object.entries(digest).map(([k, v]) => `${k}: ${v}`);
      say(
        `| ${name} | ${size} | ${times.join(" | ")} | ${calls} | ${(heap / 2 ** 20).toFixed(1)} | ${said.join(", ")} |`,
      );
      for (const { name: judged, ms } of must) {
        if (judged === name && warm.wall > ms) {
          problems.push(
            `over budget: ${name} at ${size}: ${warm.wall.toFixed(3)} ms > ${ms} ms`,
          );
        }
      }
    }
  }
  if (out) writeFileSync(out, `${table.join("\n")}\n`);
  if (same) {
    const both = [...digestsOf(table.join("\n"))].filter(([at]) =>
      same.has(at),
    );
    for (const [at, digest] of both) {
      if (same.get(at) !== digest) problems.push(`another result: ${at}`);
    }
    console.log(`scale:bench: ${both.length} results compared`);
  }
  for (const problem of problems) console.error(`scale:bench: ${problem}`);
  if (problems.length > 0) process.exitCode = 1;
}

// Only when run as a script: another one may take the inputs from here.
if (process.argv[1] === SELF) {
  const [flag, name] = process.argv.slice(2);
  if (flag === "--row") measure(name);
  else bench();
}
