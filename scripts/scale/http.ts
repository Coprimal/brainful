// `pnpm scale:http [--cold] [--must "<text>=<ms>"]... [--base
// http://localhost:5179] [--out <file>]`: how long real requests take on a dev
// server with a database of fill.ts, as a markdown table. Wall time on this Mac,
// the dev server's own work included: never CPU time. `--cold`: the server has
// just started and nobody has asked its API anything yet; no answer tells, so
// only the caller can say it. `--must`: the most ms that the median of each row
// with that text in its name may be, or its one sample.
//
// It talks to one address, and first asks for a player that only fill.ts makes,
// so it never writes into another database. What it spends there: the hourly
// refit, and one solve of a clone of p365.
// Exit 1: a row failed, or is over its `--must`. Exit 2: nothing can be timed.
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { utcDay } from "../../src/core/day.ts";
import { doorNo } from "../../src/core/doors.ts";
import { typePrice } from "../../src/core/economy/rules.ts";
import type { LevelEntry, LevelFile } from "../../src/core/level.ts";
import { LEVEL_ID } from "../../src/core/level-id.ts";
import { levelType, registry } from "../../src/core/registry.ts";
import { readLevelFiles } from "../level-files.ts";
import { limitOf } from "./bench.ts";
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

/**
 * What a script was asked; `flag` is the one that only it has. With the names of
 * its rows it also takes `--must`.
 */
export function options(
  script: string,
  flag: string,
  names: readonly string[] = [],
) {
  const canJudge = names.length > 0;
  try {
    const { values } = parseArgs({
      options: {
        base: { type: "string", default: BASE },
        out: { type: "string" },
        must: { type: "string", multiple: true, default: [] },
        [flag]: { type: "boolean", default: false },
      },
    });
    const given = values.must as string[];
    if (given.length > 0 && !canJudge) throw new Error("it takes no --must");
    const must = given.map(limitOf);
    for (const { name } of must) {
      if (!names.some((row) => row.includes(name))) {
        throw new Error(
          `no row holds "${name}"; there are ${names.join(", ")}`,
        );
      }
    }
    if (values.base !== BASE) {
      throw new Error(`--base takes only ${BASE}, not ${values.base}`);
    }
    // Now, not after minutes of timing.
    const out = typeof values.out === "string" ? resolve(values.out) : "";
    if (out && !existsSync(dirname(out))) {
      throw new Error(`no folder ${dirname(out)}`);
    }
    return { isOn: values[flag] === true, must, out };
  } catch (e) {
    return stop(
      script,
      `${(e as Error).message}\n\nUsage: pnpm ${script} [--${flag}]${canJudge ? ' [--must "<text>=<ms>"]...' : ""} [--base ${BASE}] [--out <file>]`,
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
  hearts: string[];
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

/** The names of the rows, which `--must` looks through before any request. */
const ROWS = {
  cold: "cold: GET /api/players/<marker>",
  levels: "GET /api/levels",
  levelsOfType: "GET /api/levels?type=",
  p30: "GET /api/players/<p30 clone>",
  p365: "GET /api/players/<p365 clone>",
  site: "GET /api/site?day=",
  picks: "GET /api/picks?month=",
  own: "POST /api/own (365 days)",
  board: `GET ${BOARD}?type=`,
  notDue: "GET /api/difficulty?type=, not due",
  due: "GET /api/difficulty?type=, the refit due",
  boardMe: `GET ${BOARD}/me`,
  progress: "GET /api/progress",
  submit: "POST /api/attempts/<id>/submit",
};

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

/**
 * A row with a sample for each path. `isShared`: all but the first may come from
 * the 30 s cache.
 */
async function several(
  paths: readonly string[],
  note: (last: Answer<unknown>) => string,
  {
    isShared = false,
    ...call
  }: { isShared?: boolean; post?: unknown; cookie?: string } = {},
): Promise<Cells> {
  const answers: Answer<unknown>[] = [];
  for (const path of paths) {
    const answer = await ask(path, call);
    if (answer.isKept && !(isShared && answers.length > 0)) {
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

/** The body of `POST /api/own` for all that the player has. */
function ownBody({ solves, daySolves, hearts }: Progress) {
  const ids = new Set([
    ...Object.keys(solves),
    ...Object.values(daySolves).flat(),
    ...hearts,
  ]);
  return {
    ids: [...ids].filter((id) => LEVEL_ID.test(id) && doorNo(id) === null),
    days: Object.keys(daySolves),
  };
}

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
  const {
    isOn: isCold,
    must,
    out,
  } = options(script, "cold", Object.values(ROWS));
  const marker = await checkDatabase(script);

  const say = printer(out);
  say(`# ${script}

${machine()}; ${BASE}. All times are wall ms on this Mac, from the call to the last byte, with the dev server's own work: not CPU time. Rows with ${SAMPLES} samples: the first of them, and the median of all. A row with 1 sample can be taken only once.

| request | samples | first wall ms | median wall ms | note |
| --- | ---: | ---: | ---: | --- |`);
  const problems: string[] = [];
  const row = async (
    key: keyof typeof ROWS,
    run: () => Promise<Cells> | Cells,
  ) => {
    const name = ROWS[key];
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
    // A row without a sample has a word there, which is not a number.
    const took = samples > 1 ? median : first;
    for (const { ms } of must.filter((m) => name.includes(m.name))) {
      if (samples === 0) problems.push(`no time: ${name}: ${took}`);
      else if (Number(took) > ms) {
        problems.push(`over budget: ${name}: ${took} > ${ms}`);
      }
    }
    return cells;
  };

  await row("cold", () => {
    if (!isCold) return single("not cold", "run without --cold");
    return marker.isKept
      ? single("not cold", "from the 30 s cache, which outlives the server")
      : single(marker.ms, "the first API request since the server started");
  });
  await row("levels", () => several(again("/api/levels"), listNote));
  await row("levelsOfType", () =>
    several(again(`/api/levels?type=${TYPES[0]}`), listNote),
  );
  // Another player or type each time: the server keeps an answer for 30 s.
  const clones = (of: string) =>
    Array.from(
      { length: SAMPLES },
      (_, i) => `/api/players/${of}-${String(i + 1).padStart(2, "0")}`,
    );
  await row("p30", () =>
    several(clones("p30"), () => "another clone each time"),
  );
  await row("p365", () =>
    several(clones("p365"), () => "another clone each time"),
  );
  const today = utcDay(Date.now());
  const sharedNote = () => "first: worked out; then the 30 s cache";
  await row("site", () =>
    several(again(`/api/site?day=${today}`), sharedNote, { isShared: true }),
  );
  await row("picks", () =>
    several(again(`/api/picks?month=${today.slice(0, 7)}`), sharedNote, {
      isShared: true,
    }),
  );
  await row("own", async () => {
    const { name, progress } = await signIn("p365-01");
    const post = ownBody(progress);
    const note = (a: Answer<unknown>) => {
      const { levels } = a.body as { levels: unknown[] };
      return `all of ${name}: ${levels.length} levels, ${post.days.length} days, ${size(a)}`;
    };
    return several(again("/api/own"), note, { post });
  });
  const [dueType, ...others] = TYPES.slice(0, SAMPLES + 1);
  await row("board", () =>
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
  const notDue = await row("notDue", () =>
    several(
      others.map((type) => `/api/difficulty?type=${type}`),
      () => "another type each time",
    ),
  );
  await row("due", () => {
    if (due instanceof Error) throw due;
    return dueRow(due, fresh, notDue);
  });

  const player = await signIn("p365").catch((e: Error) => e);
  await row("boardMe", () => {
    if (player instanceof Error) throw player;
    return several(again(`${BOARD}/me`), () => "as p365", {
      cookie: player.cookie,
    });
  });
  await row("progress", () => {
    if (player instanceof Error) throw player;
    const note = (a: Answer<unknown>) => {
      const n = Object.keys((a.body as Progress).solves).length;
      if (n !== 3000) throw new Error(`p365 has ${n} solves, not 3000`);
      return `as p365: ${n} solves, ${size(a)}`;
    };
    return several(again("/api/progress"), note, {
      cookie: player.cookie,
    });
  });
  await row("submit", () => {
    if (clone instanceof Error) throw clone;
    return submitRow(clone);
  });
  for (const problem of problems) console.error(`${script}: ${problem}`);
  if (problems.length > 0) process.exitCode = 1;
}

// Only when run as a script: browser.ts takes its tools from here.
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
