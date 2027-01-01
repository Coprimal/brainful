// `pnpm scale:bench [--only <row>,...] [--out <file>]`: times every row of
// rows.ts in node on the made-up site of synthetic.ts, with 100 and with 300
// published levels of each type, and prints a markdown table. Needs no database.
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

const USAGE = "Usage: pnpm scale:bench [--only <row>,...] [--out <file>]";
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

// ---- the table ---------------------------------------------------------------

function options() {
  try {
    const { values } = parseArgs({
      options: { only: { type: "string" }, out: { type: "string" } },
    });
    const only = values.only?.split(",") ?? Object.keys(rows);
    const unknown = only.filter((name) => !Object.hasOwn(rows, name));
    if (unknown.length > 0) {
      throw new Error(
        `no row ${unknown.join(", ")}; there are ${Object.keys(rows).join(", ")}`,
      );
    }
    // Now, not after minutes of timing.
    const out = values.out && resolve(values.out);
    if (out && !existsSync(dirname(out))) {
      throw new Error(`no folder ${dirname(out)}`);
    }
    return { only, out };
  } catch (e) {
    console.error(`scale:bench: ${(e as Error).message}\n\n${USAGE}`);
    process.exit(2);
  }
}

function bench() {
  const { only, out } = options();
  const table: string[] = [];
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
    }
  }
  if (out) writeFileSync(out, `${table.join("\n")}\n`);
}

// Only when run as a script: another one may take the inputs from here.
if (process.argv[1] === SELF) {
  const [flag, name] = process.argv.slice(2);
  if (flag === "--row") measure(name);
  else bench();
}
