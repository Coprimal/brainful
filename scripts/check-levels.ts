// Checks levels/ before they ship. Run as `node scripts/check-levels.ts`
// (Node strips the types). Reads level files from disk: levels/index.ts needs
// Vite's import.meta.glob.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { type ZodError, z } from "zod";
import { type Level, LevelFile } from "../src/core/level.ts";
import { levelType } from "../src/core/registry.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const USAGE = `Usage:
  pnpm levels:check    check every level

Checks: every level file against the envelope and its type's schema; no key
the schema does not know (anywhere in the level, \`data\` included); only
regular files (no symlinks); levels/<type>/<id>.json matches its type and id;
unique IDs; \`no\` and \`added\` both there or both missing (a new level leaves
them out, \`pnpm levels:stamp\` writes them when it is published); each \`no\`
unique within its type; \`timeLimit\` only on a type that allows it, and
where a type lists its \`timed\` difficulties on exactly those; a type
with a \`unique\` hook needs exactly one solution, any other type a
\`solution\` that its \`verify\` accepts; an easy level of a type with a
\`direct\` hook never needs a guess; hints (optional) are 1-3
{en, vi} of at most 200 characters each; against the base, no level is
removed and a stamped level keeps its type, \`no\` and \`added\`.

Base: the level files of git \${BASE_REF:-HEAD}. When $CI is set, BASE_REF is
required (HEAD would compare a PR against itself). No git, an all-zeros ref,
or a base without levels skips that check with a notice.`;

// Untrusted text (JSON keys, file names) must not start a new log line, or CI
// would read a "::error::" workflow command in it. Every printer goes through here.
const clean = (s: string): string =>
  Array.from(s, (c) => (c < " " || c === "\x7f" ? "?" : c)).join("");

const failures: string[] = [];
function fail(where: string, rule: string, msg: string): void {
  failures.push(clean(`${where}: [${rule}] ${msg}`));
}
function notice(msg: string): void {
  console.error(`notice: ${clean(msg)}`);
}
function usageError(msg: string): never {
  console.error(`levels:check: ${clean(msg)}\n\n${USAGE}`);
  process.exit(2);
}

function issues(e: ZodError): string {
  return e.issues
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

/** Repo-relative path with forward slashes. */
function rel(abs: string): string {
  return relative(ROOT, abs).split(sep).join("/");
}

type Entry = { path: string; abs: string; kind: "file" | "other" };

/** Every entry below `dir` (not following symlinks); [] if it is missing. */
function walk(dir: string): Entry[] {
  if (!existsSync(dir)) return [];
  const out: Entry[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, d.name);
    if (d.isDirectory()) out.push(...walk(abs));
    else out.push({ path: rel(abs), abs, kind: d.isFile() ? "file" : "other" });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

// ---- levels ----------------------------------------------------------------

const StrictLevel = z.strictObject(LevelFile.shape);

/**
 * Keys of `raw` that the schema dropped from `parsed`: some schemas (prompt,
 * credit, a type's data) strip unknown keys instead of rejecting them.
 */
function scanUnknown(
  path: string,
  raw: unknown,
  parsed: unknown,
  at: string,
): void {
  if (Array.isArray(raw)) {
    if (!Array.isArray(parsed)) return;
    raw.forEach((v, i) => {
      scanUnknown(path, v, parsed[i], `${at}[${i}]`);
    });
  } else if (
    typeof raw === "object" &&
    raw !== null &&
    typeof parsed === "object" &&
    parsed !== null
  ) {
    for (const [k, v] of Object.entries(raw)) {
      if (!Object.hasOwn(parsed, k)) {
        fail(path, "unknown-key", `key "${k}" at ${at} is not in the schema`);
      } else {
        scanUnknown(
          path,
          v,
          (parsed as Record<string, unknown>)[k],
          `${at}.${k}`,
        );
      }
    }
  }
}

type Loaded = { path: string; level: LevelFile };

function checkType(path: string, level: LevelFile, raw: unknown): void {
  const lt = levelType(level.type);
  if (lt === undefined) {
    fail(path, "type", `unknown level type "${level.type}"`);
    return;
  }
  if (level.timeLimit !== undefined && !lt.allowsTimeLimit) {
    fail(path, "time-limit", `type "${level.type}" does not allow timeLimit`);
  }
  if (lt.timed !== undefined) {
    const timed = lt.timed.includes(level.difficulty);
    if (timed !== (level.timeLimit !== undefined)) {
      fail(
        path,
        "time-limit",
        `a level of type "${level.type}" and difficulty "${level.difficulty}" ${timed ? "needs a" : "has no"} timeLimit`,
      );
    }
  }
  const data = lt.schema.safeParse(level.data);
  if (!data.success) {
    fail(path, "data-schema", issues(data.error));
    return;
  }
  scanUnknown(path, raw, { ...level, data: data.data }, "$");
  if (level.difficulty === "easy" && lt.direct?.(data.data) === false) {
    fail(
      path,
      "too-hard",
      "an easy level must be solvable step by step, without trying anything out",
    );
  }
  if (lt.unique !== undefined) {
    const result = lt.unique(data.data);
    if (result !== "unique") {
      fail(
        path,
        "unique",
        `the level must have exactly one solution, got: ${result}`,
      );
    }
    return;
  }
  const answer = lt.solution(data.data);
  if (answer === null) {
    fail(path, "solvable", "no solution found");
    return;
  }
  // A new level has no `no` and `added` yet; `verify` does not read them.
  const result = lt.verify({ ...level, data: data.data } as Level, answer);
  if (!result.ok) {
    fail(
      path,
      "solvable",
      `the type's solution does not pass verify: ${result.reason ?? "wrong"}`,
    );
  }
}

function loadLevels(): Loaded[] {
  const levels: Loaded[] = [];
  const levelsDir = join(ROOT, "levels");
  for (const e of walk(levelsDir)) {
    if (e.kind !== "file") {
      fail(e.path, "file-type", "only regular files allowed (no symlinks)");
      continue;
    }
    if (!e.path.endsWith(".json")) continue;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(e.abs, "utf8"));
    } catch {
      fail(e.path, "json", "not valid JSON");
      continue;
    }
    const parts = relative(levelsDir, e.abs).split(sep);
    if (parts.length !== 2) {
      fail(e.path, "location", "level files live at levels/<type>/<id>.json");
    }
    const env = StrictLevel.safeParse(raw);
    if (!env.success) {
      fail(e.path, "envelope", issues(env.error));
      continue;
    }
    const level = env.data;
    checkType(e.path, level, raw);
    const want = `levels/${level.type}/${level.id}.json`;
    if (parts.length === 2 && e.path !== want) {
      fail(e.path, "location", `type and id say it belongs at ${want}`);
    }
    levels.push({ path: e.path, level });
  }
  return levels;
}

function checkIds(levels: Loaded[]): void {
  const byId = new Map<string, string>();
  for (const { path, level } of levels) {
    const first = byId.get(level.id);
    if (first !== undefined) {
      fail(path, "unique-id", `id "${level.id}" is also used by ${first}`);
    } else {
      byId.set(level.id, path);
    }
  }
  const byNo = new Map<string, string>();
  let unstamped = 0;
  for (const { path, level } of levels) {
    if ((level.no === undefined) !== (level.added === undefined)) {
      fail(path, "stamp", "no and added go together: a new level has neither");
    }
    if (level.no === undefined) {
      unstamped++;
      continue;
    }
    const key = `${level.type}#${level.no}`;
    const first = byNo.get(key);
    if (first !== undefined) {
      fail(
        path,
        "unique-no",
        `no ${level.no} of type "${level.type}" is also used by ${first}`,
      );
    } else {
      byNo.set(key, path);
    }
  }
  if (unstamped > 0) {
    notice(
      `${unstamped} level(s) not numbered yet: pnpm levels:stamp does it when they are published`,
    );
  }
}

// ---- git base --------------------------------------------------------------

type Git = { missing: boolean; status: number | null; out: Buffer };

function git(args: string[], input?: string): Git {
  const r = spawnSync("git", args, {
    cwd: ROOT,
    stdio: "pipe",
    input,
    maxBuffer: 1024 ** 3,
  });
  const missing = (r.error as NodeJS.ErrnoException | undefined)?.code;
  return { missing: missing === "ENOENT", status: r.status, out: r.stdout };
}

let baseCache: { commit: string | null } | undefined;

/** The base commit, or null (after a notice or a failure) when there is none. */
function baseCommit(): string | null {
  if (baseCache) return baseCache.commit;
  const explicit = process.env.BASE_REF || undefined;
  const ref = explicit ?? "HEAD";
  let commit: string | null = null;
  if (explicit === undefined && process.env.CI) {
    fail(
      "BASE_REF",
      "base",
      "is required when CI is set: without it the base is HEAD, which compares a PR against itself",
    );
  } else if (ref.startsWith("-")) {
    fail("BASE_REF", "base", "must not start with -");
  } else if (/^0+$/.test(ref)) {
    notice(`BASE_REF ${ref} is all zeros: no base, skipping base checks`);
  } else {
    const r = git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
    if (r.missing) {
      notice("git not found: skipping base checks");
    } else if (r.status !== 0) {
      if (explicit !== undefined) {
        fail(
          `BASE_REF=${ref}`,
          "base",
          "does not resolve to a commit (in CI, fetch enough history)",
        );
      } else {
        notice("HEAD is not a usable git commit: skipping base checks");
      }
    } else {
      commit = r.out.toString("utf8").trim();
    }
  }
  baseCache = { commit };
  return commit;
}

function baseLabel(): string {
  return process.env.BASE_REF || "HEAD";
}

// Only what the base check compares, so an older envelope still reads.
const BaseLevel = z.object({
  id: z.string(),
  type: z.string(),
  no: z.int().optional(),
  added: z.string().optional(),
});
type BaseLevel = z.infer<typeof BaseLevel>;

/** The base's levels/<type>/<id>.json files; null when there is no base. */
function readBaseLevels(): BaseLevel[] | null {
  const commit = baseCommit();
  if (commit === null) return null;
  const tree = git(["ls-tree", "-r", "-z", commit, "--", "levels/"]);
  const blobs = tree.out
    .toString("utf8")
    .split("\0")
    .flatMap((line) => {
      const m = /^\d+ blob ([0-9a-f]+)\t(levels\/[^/]+\/[^/]+\.json)$/.exec(
        line,
      );
      return m ? [{ sha: m[1], path: m[2] }] : [];
    });
  if (blobs.length === 0) {
    notice(`${baseLabel()} has no levels: skipping the base checks`);
    return null;
  }
  // One process for every file, each answered as "<sha> blob <size>\n<text>\n".
  const { out } = git(
    ["cat-file", "--batch"],
    blobs.map((b) => `${b.sha}\n`).join(""),
  );
  let at = 0;
  return blobs.flatMap(({ path }) => {
    const start = out.indexOf("\n", at) + 1;
    const size = Number(out.toString("utf8", at, start).split(" ")[2]);
    const text = out.toString("utf8", start, start + size);
    at = start + size + 1;
    try {
      return [BaseLevel.parse(JSON.parse(text))];
    } catch {
      fail(`${baseLabel()}:${path}`, "base", "base level cannot be read");
      return [];
    }
  });
}

function checkBase(levels: Loaded[]): void {
  const base = readBaseLevels();
  if (base === null) return;
  const vs = `vs ${baseLabel()}`;
  const byId = new Map(levels.map((l) => [l.level.id, l]));
  for (const was of base) {
    const now = byId.get(was.id);
    if (now === undefined) {
      fail(
        `levels/${was.type}/${was.id}.json`,
        "base-removed",
        `level "${was.id}" was removed (or is not valid) ${vs}`,
      );
      continue;
    }
    if (was.no === undefined) continue; // not published yet
    for (const key of ["type", "no", "added"] as const) {
      if (now.level[key] !== was[key]) {
        fail(
          now.path,
          "base-changed",
          `${key} was ${was[key]}, now ${now.level[key] ?? "missing"} ${vs}: it never changes once published`,
        );
      }
    }
  }
}

// ---- main ------------------------------------------------------------------

let values: { help?: boolean };
try {
  ({ values } = parseArgs({
    options: { help: { type: "boolean", short: "h" } },
  }));
} catch (e) {
  usageError((e as Error).message);
}

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const levels = loadLevels();
checkIds(levels);
checkBase(levels);

if (failures.length > 0) {
  console.error(`levels:check: ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`levels:check: OK (${levels.length} levels)`);
