// `pnpm scale:http [--cold] [--base http://localhost:5179] [--out <file>]`: how
// long real requests take on a dev server with a database of fill.ts, as a
// markdown table. Wall time on this Mac, the dev server's own work included:
// never CPU time. `--cold`: the server has just started and nobody has asked its
// API anything yet; no answer tells, so only the caller can say it.
//
// It talks to one address, and first asks for a player that only fill.ts makes,
// so it never writes into another database. What it spends there: the hourly
// refit, and one solve of a clone of p365.
// Exit 1: a row failed. Exit 2: nothing can be timed.
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { utcDay } from "../../src/core/day.ts";
import { typePrice } from "../../src/core/economy/rules.ts";
import type { LevelEntry, LevelFile } from "../../src/core/level.ts";
import { levelType, registry } from "../../src/core/registry.ts";
import { readLevelFiles } from "../level-files.ts";
import { MARKER_ID } from "./synthetic.ts";

// ---- for browser.ts too ------------------------------------------------------

/** Never another one: 5173 and 5175 are the owner's own servers. */
export const BASE = "http://localhost:5179";
export const TYPES = Object.keys(registry);
/** The clone of p365 that only the browser plays as. */
export const BROWSER_CLONE = "p365-40";

/** Nothing can be timed. */
export function stop(script: string, message: string): never {
  console.error(`${script}: ${message}`);
  process.exit(2);
}

/** What a script was asked; `flag` is the one that only it has. */
export function options(script: string, flag: string) {
  try {
    const { values } = parseArgs({
      options: {
        base: { type: "string", default: BASE },
        out: { type: "string" },
        [flag]: { type: "boolean", default: false },
      },
    });
    if (values.base !== BASE) {
      throw new Error(`--base takes only ${BASE}, not ${values.base}`);
    }
    // Now, not after minutes of timing.
    const out = typeof values.out === "string" ? resolve(values.out) : "";
    if (out && !existsSync(dirname(out))) {
      throw new Error(`no folder ${dirname(out)}`);
    }
    return { isOn: values[flag] === true, out };
  } catch (e) {
    return stop(
      script,
      `${(e as Error).message}\n\nUsage: pnpm ${script} [--${flag}] [--base ${BASE}] [--out <file>]`,
    );
  }
}

/** Prints lines, and writes them to `out` if there is one. */
export function printer(out: string) {
  if (out) writeFileSync(out, "");
  return (line: string) => {
    console.log(line);
    if (out) appendFileSync(out, `${line}\n`);
  };
}

export const machine = () =>
  `Node ${process.version} on ${cpus()[0].model}, ${new Date().toISOString()}`;

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

// All local requests share one limit, 200 calls in 60 s (cloudflare.config.ts).
const MOST_CALLS = 150;
const WINDOW_MS = 60_000;
const calls: number[] = [];
export const countCall = () => calls.push(Date.now());

/** Waits until `n` more calls may be sent. */
export async function room(n = 1) {
  for (;;) {
    const recent = calls.filter((at) => at > Date.now() - WINDOW_MS);
    const over = recent.length + n - MOST_CALLS;
    if (over <= 0) return;
    await sleep(recent[over - 1] + WINDOW_MS + 5 - Date.now());
  }
}

type Answer<T> = {
  /** From the call to the last byte. */
  ms: number;
  bytes: number;
  body: T;
  /** The session that it starts. */
  cookie: string;
  /** From what `shared` of src/worker/leaderboard.ts keeps for 30 s. */
  isKept: boolean;
};

/** One call to the API, when its turn comes; throws unless it answers 200. */
export async function ask<T>(
  path: string,
  { post, cookie }: { post?: unknown; cookie?: string } = {},
): Promise<Answer<T>> {
  await room();
  countCall();
  const method = post === undefined ? "GET" : "POST";
  const start = performance.now();
  const res = await fetch(BASE + path, {
    method,
    redirect: "error",
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(post === undefined
        ? {}
        : { Origin: BASE, "Content-Type": "application/json" }),
    },
    body: post === undefined ? undefined : JSON.stringify(post),
  });
  const text = await res.text();
  const ms = performance.now() - start;
  if (res.status !== 200) {
    throw new Error(`${method} ${path} answers ${res.status}`);
  }
  return {
    ms,
    bytes: Buffer.byteLength(text),
    body: JSON.parse(text) as T,
    cookie: res.headers.getSetCookie()[0]?.split(";")[0] ?? "",
    isKept: res.headers.get("CF-Cache-Status") === "HIT",
  };
}

/** Stops unless the server has a database of fill.ts. The very first call. */
export async function checkDatabase(script: string) {
  const answer = await ask<{ nickname?: string }>(
    `/api/players/${MARKER_ID}`,
  ).catch((e: Error) => {
    const { code } = (e.cause ?? {}) as { code?: string };
    const why = code ? `${e.message} (${code})` : e.message;
    return stop(script, `no database of scale:fill at ${BASE}: ${why}`);
  });
  if (answer.body.nickname !== MARKER_ID) {
    stop(script, `no database of scale:fill at ${BASE}: not its marker player`);
  }
  return answer;
}

export type Progress = {
  me: { id: string };
  solves: Record<string, unknown>;
  daySolves: Record<string, string[]>;
};

/** Signs in on the dev site as a player of fill.ts, never as a new one. */
export async function signIn(name: string) {
  const { cookie } = await ask("/api/auth/dev", { post: { name } });
  const { body } = await ask<Progress>("/api/progress", { cookie });
  if (body.me.id !== name) {
    throw new Error(`the sign-in as ${name} is another player, ${body.me.id}`);
  }
  return { name, cookie, progress: body };
}

/** The hand-made levels that are published. */
export const madeLevels = (): LevelFile[] =>
  readLevelFiles(fileURLToPath(new URL("../..", import.meta.url)))
    .map(({ file }) => file)
    .filter((l) => l.no !== undefined && l.added !== undefined);

export type List = { version: number; levels: LevelEntry[] };

// ---- the rows ----------------------------------------------------------------

const SAMPLES = 10;
/** The board of the rows about boards: all stars, and it can be of one type. */
const BOARD = "/api/boards/stars-all";

const median = (list: readonly number[]) => {
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[half]
    : (sorted[half - 1] + sorted[half]) / 2;
};

type Cells = { first: string; median: string; samples: number; note: string };

/** A row with one sample, or the word that says why there is none. */
const single = (value: number | string, note: string): Cells => ({
  first: typeof value === "number" ? value.toFixed(1) : value,
  median: "-",
  samples: typeof value === "number" ? 1 : 0,
  note,
});

/** A row with a sample for each path. */
async function several(
  paths: readonly string[],
  note: (last: Answer<unknown>) => string,
  cookie?: string,
): Promise<Cells> {
  const answers: Answer<unknown>[] = [];
  for (const path of paths) {
    const answer = await ask(path, { cookie });
    if (answer.isKept) {
      throw new Error(`${path} came from the 30 s cache: wait and run again`);
    }
    answers.push(answer);
  }
  const times = answers.map((a) => a.ms);
  return {
    first: times[0].toFixed(1),
    median: median(times).toFixed(1),
    samples: times.length,
    note: note(answers[answers.length - 1]),
  };
}

const again = (path: string) => Array<string>(SAMPLES).fill(path);
const size = ({ bytes }: Answer<unknown>) => `${Math.round(bytes / 1000)} kB`;
const listNote = (a: Answer<unknown>) =>
  `${(a.body as List).levels.length} levels, ${size(a)}`;

const playedToday = ({ daySolves }: Progress) =>
  daySolves[utcDay(Date.now())]?.length ?? 0;
/** As fill.ts leaves every clone: with two solves on the real day. */
const isUnspent = (progress: Progress) => playedToday(progress) === 2;

/** The first clone of p365 that no run has solved a level as. */
async function unspentClone() {
  for (let n = 1; n < 40; n++) {
    const clone = await signIn(`p365-${String(n).padStart(2, "0")}`);
    if (isUnspent(clone.progress)) return { ...clone, n };
  }
}

/** One solve, as the site sends it; only the submit is timed. */
async function submitRow(
  clone: Awaited<ReturnType<typeof unspentClone>>,
): Promise<Cells> {
  if (!clone) {
    return single("refill", "no clone of p365 has two solves today");
  }
  const { name, cookie, progress } = clone;
  const solutionOf = (level: LevelFile) => {
    const submission = levelType(level.type)?.solution(level.data);
    return submission ?? undefined;
  };
  const level = madeLevels().find(
    (l) =>
      l.timeLimit === undefined &&
      typePrice(l.type) === undefined &&
      !Object.hasOwn(progress.solves, l.id) &&
      solutionOf(l) !== undefined,
  );
  if (!level) throw new Error(`${name} has solved every hand-made level`);
  const version = async () => (await ask<List>("/api/levels")).body.version;

  const before = await version();
  const { body: attempt } = await ask<{ id: string }>("/api/attempts", {
    cookie,
    post: { levelId: level.id },
  });
  const { ms, body } = await ask<{ ok: boolean; reason?: string }>(
    `/api/attempts/${attempt.id}/submit`,
    { cookie, post: { submission: solutionOf(level) } },
  );
  if (!body.ok) throw new Error(`${level.id} was refused: ${body.reason}`);
  const after = await version();
  if (after !== before) {
    throw new Error(
      `the solve of ${level.id} opened a reserve: version ${before} is now ${after}`,
    );
  }
  return single(ms, `${level.id} by ${name}; version ${before} stayed`);
}

/** Of the first request for a fit, after the ones that only read theirs. */
function dueRow(
  due: Answer<{ levels: unknown[] }>,
  /** Neither script has run on this database before. */
  isFresh: boolean,
  notDue: Cells,
): Cells {
  const took = `answered in ${due.ms.toFixed(1)} wall ms`;
  if (due.body.levels.length === 0) {
    return single("not due", `no fitted level; ${took}`);
  }
  if (due.isKept) return single("cannot tell", "from the 30 s cache");
  if (!isFresh) {
    return single("cannot tell", `this database was used before; ${took}`);
  }
  if (notDue.samples === 0) {
    return single("cannot tell", `no kept fit to compare with; ${took}`);
  }
  // A guest may have been here, which leaves no trace. A refit is slower.
  if (due.ms <= Number(notDue.median)) {
    return single("cannot tell", `no slower than a kept fit; ${took}`);
  }
  return single(due.ms, `all ${TYPES.length} types fitted`);
}

async function main() {
  const script = "scale:http";
  const { isOn: isCold, out } = options(script, "cold");
  const marker = await checkDatabase(script);

  const say = printer(out);
  say(`# ${script}

${machine()}; ${BASE}. All times are wall ms on this Mac, from the call to the last byte, with the dev server's own work: not CPU time. Rows with ${SAMPLES} samples: the first of them, and the median of all. A row with 1 sample can be taken only once.

| request | samples | first wall ms | median wall ms | note |
| --- | ---: | ---: | ---: | --- |`);
  const row = async (name: string, run: () => Promise<Cells> | Cells) => {
    let cells: Cells;
    try {
      cells = await run();
    } catch (e) {
      const why = (e as Error).message;
      console.error(`${script}: ${name}: ${why}`);
      process.exitCode = 1;
      cells = single("FAILED", why);
    }
    const { samples, first, median, note } = cells;
    say(`| ${name} | ${samples} | ${first} | ${median} | ${note} |`);
    return cells;
  };

  await row("cold: GET /api/players/<marker>", () => {
    if (!isCold) return single("not cold", "run without --cold");
    return marker.isKept
      ? single("not cold", "from the 30 s cache, which outlives the server")
      : single(marker.ms, "the first API request since the server started");
  });
  await row("GET /api/levels", () => several(again("/api/levels"), listNote));
  await row("GET /api/levels?type=", () =>
    several(again(`/api/levels?type=${TYPES[0]}`), listNote),
  );
  // Another player or type each time: the server keeps an answer for 30 s.
  const clones = (of: string) =>
    Array.from(
      { length: SAMPLES },
      (_, i) => `/api/players/${of}-${String(i + 1).padStart(2, "0")}`,
    );
  await row("GET /api/players/<p30 clone>", () =>
    several(clones("p30"), () => "another clone each time"),
  );
  await row("GET /api/players/<p365 clone>", () =>
    several(clones("p365"), () => "another clone each time"),
  );
  const [dueType, ...others] = TYPES.slice(0, SAMPLES + 1);
  await row(`GET ${BOARD}?type=`, () =>
    several(
      others.map((type) => `${BOARD}?type=${type}`),
      () => "another type each time",
    ),
  );

  const clone = await unspentClone().catch((e: Error) => e);
  const isFresh = async () =>
    !(clone instanceof Error) &&
    clone?.n === 1 &&
    isUnspent((await signIn(BROWSER_CLONE)).progress);
  const fresh = await isFresh().catch(() => false);
  // Before every other request for a fit: the first one refits them all.
  const due = await ask<{ levels: unknown[] }>(
    `/api/difficulty?type=${dueType}`,
  ).catch((e: Error) => e);
  const notDue = await row("GET /api/difficulty?type=, not due", () =>
    several(
      others.map((type) => `/api/difficulty?type=${type}`),
      () => "another type each time",
    ),
  );
  await row("GET /api/difficulty?type=, the refit due", () => {
    if (due instanceof Error) throw due;
    return dueRow(due, fresh, notDue);
  });

  const player = await signIn("p365").catch((e: Error) => e);
  await row(`GET ${BOARD}/me`, () => {
    if (player instanceof Error) throw player;
    return several(again(`${BOARD}/me`), () => "as p365", player.cookie);
  });
  await row("GET /api/progress", () => {
    if (player instanceof Error) throw player;
    const note = (a: Answer<unknown>) => {
      const n = Object.keys((a.body as Progress).solves).length;
      if (n !== 3000) throw new Error(`p365 has ${n} solves, not 3000`);
      return `as p365: ${n} solves, ${size(a)}`;
    };
    return several(again("/api/progress"), note, player.cookie);
  });
  await row("POST /api/attempts/<id>/submit", () => {
    if (clone instanceof Error) throw clone;
    return submitRow(clone);
  });
}

// Only when run as a script: browser.ts takes its tools from here.
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
