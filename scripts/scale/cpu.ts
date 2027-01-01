// `pnpm scale:cpu --base <url> [--out <file>]`: runs the rows of rows.ts that the
// Worker's CPU limit judges on the probe of cpu/, a Worker that is deployed for
// this and deleted afterwards, and prints which of them it cuts off. The CPU time
// itself stands in the probe's log (`cloudflare observability tail`).
// `pnpm scale:cpu --local [--only <row>,...] [--must <row>=<ms>,...]...
// [--out <file>]`: the same in node and a few rows more, with their CPU time.
// `--must`: the most ms that each run of a row after its first may take; exit 1
// when one is over.
//
// Nothing here comes from cpu/: `--local` has to work without that folder.
import { existsSync, realpathSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chosen, sharedInputs } from "./bench.ts";
import { machine, printer, stop } from "./http.ts";
import {
  type Inputs,
  inputName,
  type Player,
  rows,
  SIZES,
  type Size,
  spin,
} from "./rows.ts";

const USAGE =
  "Usage: pnpm scale:cpu (--base https://brainful-scale.<account>.workers.dev | --local [--only <row>,...] [--must <row>=<ms>,...]...) [--out <file>]";

// ---- what is run, and how many requests it may take --------------------------

/** From the first one on, each `n` is twice the one before. */
const SPINS = 20;
const SPIN_FROM = 2 ** 12;
const spinSizes = Array.from({ length: SPINS }, (_, i) => SPIN_FROM * 2 ** i);

const AT_BOTH = [
  "cold.all",
  "picks.day",
  "submit.core",
  "refit.all",
  "list.type",
  "ledger.read",
];
const PLAN: readonly (readonly [name: string, size: Size])[] = [
  ...SIZES.flatMap((size) => AT_BOTH.map((name) => [name, size] as const)),
  // Far over the limit, to see a row cut off. That may cost the Worker its
  // inputs, so it is the last one.
  ["badges.30", SIZES[0]],
];

/** The rows of `--local`: no request counts there. */
const LOCAL: typeof PLAN = [
  ...PLAN,
  ["badges.30", SIZES[1]],
  ...["badges.365", "site.day", "picks.month", "own.365"].flatMap((name) =>
    SIZES.map((size) => [name, size] as const),
  ),
];

/** Runs of a row that pass. */
const RUNS = 3;
/** More tries of a row after it was cut off. */
const RETRIES = 1;
/** How often an input may be sent: the Worker can lose it. */
const LOADS = 3;
/** The end, whatever happens. */
const MOST_REQUESTS = 400;

// ---- the inputs in parts -----------------------------------------------------

type Shared = ReadonlyMap<string, Inputs[keyof Inputs]>;
type Mode = "json" | "text";

/** The longest body of a part, as cpu/worker.ts takes it. */
const MOST: Readonly<Record<Mode, number>> = {
  json: 256 * 1024,
  text: 1024 * 1024,
};
/** For the names of the fields around a slice. */
const SPARE = 100;

/** The list in slices that fit into a part each, as JSON. */
function slices<T>(list: readonly T[]): T[][] {
  const found: T[][] = [];
  let bytes = Number.POSITIVE_INFINITY;
  for (const item of list) {
    const size = Buffer.byteLength(JSON.stringify(item)) + 1;
    if (bytes + size > MOST.json - SPARE) {
      found.push([]);
      bytes = 0;
    }
    found[found.length - 1].push(item);
    bytes += size;
  }
  return found;
}

/** The levels that stand side by side and are of one type, together. */
function byType(levels: Inputs["levels"]): Inputs["levels"][number][][] {
  const lists: Inputs["levels"][number][][] = [];
  for (const level of levels) {
    const last = lists[lists.length - 1];
    if (last?.[0].type === level.type) last.push(level);
    else lists.push([level]);
  }
  return lists;
}

/** Each slice under the field that it continues. */
function playerParts({ solves, ledger, daySolves, rows, ...rest }: Player) {
  return [
    rest,
    ...slices(Object.entries(solves)).map((s) => ({
      solves: Object.fromEntries(s),
    })),
    ...slices(ledger).map((s) => ({ ledger: s })),
    ...slices(Object.entries(daySolves)).map((s) => ({
      daySolves: Object.fromEntries(s),
    })),
    ...slices(rows.ledger).map((s) => ({ rows: { ledger: s } })),
    ...slices(rows.days).map((s) => ({ rows: { days: s } })),
  ];
}

const isLevels = (
  list: Inputs["levels"] | Inputs["counts"],
): list is Inputs["levels"] => "type" in list[0];

/** The bodies that bring the input to the Worker, which joins them in order. */
export function partsOf(input: Inputs[keyof Inputs]): {
  mode: Mode;
  bodies: string[];
} {
  if (typeof input === "string") {
    const bodies: string[] = [];
    for (let at = 0; at < input.length; at += MOST.text) {
      bodies.push(input.slice(at, at + MOST.text));
    }
    return { mode: "text", bodies };
  }
  const whole = JSON.stringify(input);
  if (Buffer.byteLength(whole) <= MOST.json) {
    return { mode: "json", bodies: [whole] };
  }
  let parts: unknown[];
  if ("solves" in input) parts = playerParts(input);
  else if (isLevels(input)) parts = slices(byType(input)).map((s) => s.flat());
  else parts = slices(input);
  return { mode: "json", bodies: parts.map((part) => JSON.stringify(part)) };
}

// ---- at Cloudflare -----------------------------------------------------------

type Answer = { status: number; text: string };
/** One request to the probe; status 0 when no answer came. */
export type Send = (
  query: Record<string, string>,
  body: string,
) => Promise<Answer>;

function sendTo(origin: string): Send {
  return async (query, body) => {
    try {
      const res = await fetch(`${origin}/?${new URLSearchParams(query)}`, {
        method: "POST",
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(60_000),
      });
      return { status: res.status, text: await res.text() };
    } catch (e) {
      const { cause = e } = e as Error;
      return { status: 0, text: String(cause) };
    }
  };
}

/** What an answer that is not 200 says. */
function failure({ status, text }: Answer): string {
  const code = text.match(/error(?: code)?:? ?1\d{3}/i)?.[0];
  const said = code ?? text.replace(/[\s|]+/g, " ").slice(0, 80);
  // The probe's own answers: nothing was cut off.
  const isOwn = status === 404 || status === 500;
  return `${isOwn ? "error" : "cut off"} (${status}: ${said})`;
}

/** Runs the whole plan on the probe; `say` gets the table line by line. */
export async function probe(
  send: Send,
  shared: Shared,
  say: (line: string) => void,
) {
  let sent = 0;
  const ask = (query: Record<string, string>, body = "") => {
    if (sent >= MOST_REQUESTS) {
      throw new Error(`stopped after ${MOST_REQUESTS} requests`);
    }
    sent++;
    return send(query, body);
  };

  const notes: string[] = [];
  const loads = new Map<string, number>();
  /** Sends the inputs that may be sent again; false if that is none. */
  const load = async (names: readonly string[]) => {
    const open = names.filter((name) => (loads.get(name) ?? 0) < LOADS);
    for (const name of open) {
      const input = shared.get(name);
      if (input === undefined) throw new Error(`no input ${name}`);
      const no = (loads.get(name) ?? 0) + 1;
      loads.set(name, no);
      const { mode, bodies } = partsOf(input);
      const of = String(bodies.length);
      for (const [i, body] of bodies.entries()) {
        const query = { put: name, part: String(i), of, mode };
        const answer = await ask(query, body);
        if (answer.status !== 200) {
          notes.push(`${name}, part ${i + 1} of ${of}: ${failure(answer)}`);
        }
      }
      if (no > 1) notes.push(`${name}: sent again`);
    }
    return open.length > 0;
  };

  const runRow = async (name: string, size: Size) => {
    const names = rows[name].needs.map((need) => inputName(need, size));
    const unsent = names.filter((input) => !loads.has(input));
    if (unsent.length > 0) await load(unsent);
    const runs: string[] = [];
    const digests = new Set<string>();
    let passed = 0;
    let cuts = 0;
    while (passed < RUNS && cuts <= RETRIES) {
      const answer = await ask({ run: name, size });
      if (answer.status === 200) {
        passed++;
        runs.push("200");
        digests.add(answer.text);
      } else if (answer.status === 409) {
        const { missing } = JSON.parse(answer.text) as { missing: string[] };
        if (await load(names.filter((input) => missing.includes(input)))) {
          continue;
        }
        runs.push(`not held (409: ${missing.join(" ")})`);
        break;
      } else {
        cuts++;
        runs.push(failure(answer));
      }
    }
    say(
      `| ${name} | ${size} | ${runs.join(", ")} | ${[...digests].join(" / ")} |`,
    );
  };

  try {
    say("| spin n | status | digest |\n| ---: | --- | --- |");
    let last = 0;
    for (const n of spinSizes) {
      const answer = await ask({ run: "spin", n: String(n) });
      const isOk = answer.status === 200;
      say(
        `| ${n} | ${isOk ? 200 : failure(answer)} | ${isOk ? answer.text : ""} |`,
      );
      if (!isOk) break;
      last = n;
    }
    if (!last) throw new Error("the probe does not answer (yet)");
    say(`\nThe last spin that passed: ${last}\n`);

    say("| row | levels | runs | digest |\n| --- | ---: | --- | --- |");
    for (const [name, size] of PLAN) await runRow(name, size);
  } finally {
    if (notes.length > 0) say("");
    for (const note of notes) say(`- ${note}`);
    say(`\nrequests: ${sent} of ${MOST_REQUESTS}`);
  }
}

// ---- in node -----------------------------------------------------------------

/** The CPU time of one call in ms, and what it gives as the probe says it. */
function timed(run: () => unknown) {
  const before = process.cpuUsage();
  const result = run();
  const { user, system } = process.cpuUsage(before);
  return {
    cpu: ((user + system) / 1000).toFixed(3),
    digest: JSON.stringify(result),
  };
}

function local(
  say: (line: string) => void,
  { only, must }: ReturnType<typeof chosen>,
) {
  say("| spin n | cpu ms | digest |\n| ---: | ---: | --- |");
  for (const n of spinSizes) {
    const { cpu, digest } = timed(() => ({ x: spin(n) }));
    say(`| ${n} | ${cpu} | ${digest} |`);
  }

  const texts = new Map(
    [...sharedInputs()].map(([name, input]) => [name, JSON.stringify(input)]),
  );
  const problems: string[] = [];
  say(
    "\n| row | levels | cpu ms of each run | digest |\n| --- | ---: | ---: | --- |",
  );
  for (const [name, size] of LOCAL) {
    if (!only.includes(name)) continue;
    const { needs, run } = rows[name];
    // Read anew for each row: what the site keeps for a list is not there yet.
    const inputs = Object.fromEntries(
      needs.map((need) => [
        need,
        JSON.parse(texts.get(inputName(need, size)) as string),
      ]),
    ) as Inputs;
    const runs = Array.from({ length: RUNS }, () => timed(() => run(inputs)));
    const digests = new Set(runs.map(({ digest }) => digest));
    say(
      `| ${name} | ${size} | ${runs.map(({ cpu }) => cpu).join(", ")} | ${[...digests].join(" / ")} |`,
    );
    for (const { name: judged, ms } of must) {
      if (judged !== name) continue;
      for (const { cpu } of runs.slice(1)) {
        if (Number(cpu) > ms) {
          problems.push(`${name} at ${size}: ${cpu} ms > ${ms} ms`);
        }
      }
    }
  }
  for (const problem of problems) {
    console.error(`scale:cpu: over budget: ${problem}`);
  }
  if (problems.length > 0) process.exitCode = 1;
}

// ---- the script --------------------------------------------------------------

/** The probe's address, and no other one: never the site's. */
function originOf(base: string): string {
  const url = new URL(base);
  const isProbe =
    url.protocol === "https:" &&
    /^brainful-scale\.[a-z0-9-]+\.workers\.dev$/.test(url.host) &&
    !url.username &&
    !url.password;
  if (!isProbe) throw new Error(`--base is not the probe's address: ${base}`);
  return url.origin;
}

function options() {
  try {
    const { values } = parseArgs({
      options: {
        base: { type: "string" },
        local: { type: "boolean", default: false },
        only: { type: "string" },
        must: { type: "string", multiple: true },
        out: { type: "string" },
      },
    });
    if (values.local === (values.base !== undefined)) {
      throw new Error("it takes either --base or --local");
    }
    if (!values.local && (values.only ?? values.must) !== undefined) {
      throw new Error("--only and --must go with --local alone");
    }
    const names = [...new Set(LOCAL.map(([name]) => name))];
    const choice = chosen(names, values);
    const origin = values.base === undefined ? "" : originOf(values.base);
    // Now, not after the run.
    const out = values.out ? resolve(values.out) : "";
    if (out && !existsSync(dirname(out))) {
      throw new Error(`no folder ${dirname(out)}`);
    }
    return { origin, out, choice };
  } catch (e) {
    return stop("scale:cpu", `${(e as Error).message}\n\n${USAGE}`);
  }
}

async function main() {
  const { origin, out, choice } = options();
  const say = printer(out);
  say(`# scale:cpu ${origin ? `--base ${origin}` : "--local"}\n`);
  say(`${machine()}\n`);
  if (!origin) return local(say, choice);
  try {
    await probe(sendTo(origin), sharedInputs(), say);
  } catch (e) {
    stop("scale:cpu", (e as Error).message);
  }
}

// Only when run as a script: `probe` can also run on a probe in node.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
