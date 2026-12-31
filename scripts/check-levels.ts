// Checks levels/ before they ship. Run as `node scripts/check-levels.ts`
// (Node strips the types). Reads level files from disk: levels/index.ts needs
// Vite's import.meta.glob.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";
import { typePrice } from "../src/core/economy/rules.ts";
import { type LevelFile, LevelSource } from "../src/core/level.ts";
import { GENERATED_FROM, isGenerated } from "../src/core/level-id.ts";
import { levelType } from "../src/core/registry.ts";
import { boardKey, checkLevel, issues } from "./check-level.ts";
import { withBands } from "./level-files.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const DOORS = "src/core/door-order.json";

const USAGE = `Usage:
  pnpm levels:check    check every level

Checks: every level file against the envelope and its type's schema; no key
the schema does not know (anywhere in the level, \`data\` included); only
regular files (no symlinks); levels/<type>/<id>.json matches its type and id;
unique IDs; \`no\` and \`added\` both there or both missing (a new level leaves
them out, \`pnpm levels:stamp\` writes them when it is published); a level
with a \`no\` has a \`difficulty\` (a new one may leave it out: it is checked
with the one its \`effort\` gives it, which \`pnpm levels:stamp\` writes
together with \`no\`); each \`no\` unique within its type and at most ${GENERATED_FROM - 1},
and no level id starts with "gen-" (generated levels have those, and they are
not files); no two levels of a type with the same board;
\`timeLimit\` only on a type that allows it, and where a type lists its
\`timed\` difficulties on exactly those, never under its \`minSeconds\`; a super
hard level only in a type that has such levels, and never with a
\`timeLimit\`; a type with a \`unique\` hook needs exactly one solution, any other
type a \`solution\` that its \`verify\` accepts; an easy level of a type with a
\`direct\` hook never needs a guess; where a type has a \`seen\` hook (3D
boards), no cell the player needs is hidden from all four sides, and an easy
level shows every cell in the first view; no level can be solved without
what its type is about (an \`idle\` hook); nothing a type's \`flaw\` hook
finds unfair or unclear; hints (optional) are 1-3 {en, vi}
of at most 200 characters each; against the base, no level is removed and a
stamped level keeps its type, \`no\`, \`added\` and \`difficulty\` (but for the
one relabel named in checkBase); no level id
starts with "door-"; the doors (${DOORS}) are a list of stamped levels, none
of them twice, that begins with the base's doors, unchanged. A stamped level
without a door is only a notice (\`pnpm levels:stamp\` adds it), and the
pacing of the doors is not checked. A label in the file unlike the estimate
of a type with a \`rate\` hook is only a notice too.

Base: the levels and doors of git \${BASE_REF:-HEAD}. When $CI is set, BASE_REF is
required (HEAD would compare a PR against itself). No git, an all-zeros ref,
or a base without levels or without doors skips that check with a notice.`;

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

const StrictLevel = z.strictObject(LevelSource.shape);

/** `file` is what the file says, `level` the same with its band filled in. */
type Loaded = { path: string; file: LevelSource; level: LevelFile };

function loadLevels(): Loaded[] {
  const found: { path: string; raw: unknown; file: LevelSource }[] = [];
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
    const file = env.data;
    const want = `levels/${file.type}/${file.id}.json`;
    if (parts.length === 2 && e.path !== want) {
      fail(e.path, "location", `type and id say it belongs at ${want}`);
    }
    found.push({ path: e.path, raw, file });
  }
  // Only now: a band depends on every other level of the type.
  const levels = withBands(found.map((l) => l.file));
  return found.map(({ path, raw, file }, i) => {
    const level = levels[i];
    const problems = checkLevel(level, raw);
    for (const { rule, msg } of problems) fail(path, rule, msg);
    if (problems.length === 0 && file.difficulty !== undefined) {
      compareRating(path, level);
    }
    return { path, file, level };
  });
}

/** Tells when a label is not what the type's estimate says; never a failure. */
function compareRating(path: string, level: LevelFile): void {
  const rating = levelType(level.type)?.rate?.(level.data) ?? "unrated";
  // An estimate goes up to hard, so for a super hard level that is no news.
  const most = level.difficulty === "superhard" ? "hard" : level.difficulty;
  if (rating === "unrated" || rating.difficulty === most) return;
  const { difficulty, reason, params } = rating;
  const why = reason.en.replace(/\{(\w+)\}/g, (_, name) => `${params?.[name]}`);
  notice(
    `${path} is ${level.difficulty}, its type's estimate says ${difficulty} (${why})`,
  );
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
    if (isGenerated(level.id)) {
      fail(
        path,
        "generated-id",
        'an id that starts with "gen-" is a generated level\'s',
      );
    }
  }
  const byNo = new Map<string, string>();
  let unstamped = 0;
  for (const { path, file, level } of levels) {
    if ((level.no === undefined) !== (level.added === undefined)) {
      fail(path, "stamp", "no and added go together: a new level has neither");
    }
    if (level.no === undefined) {
      unstamped++;
      continue;
    }
    if (file.difficulty === undefined) {
      fail(
        path,
        "stamp",
        "a level with a no needs a difficulty: pnpm levels:stamp writes both together",
      );
    }
    if (level.no >= GENERATED_FROM) {
      fail(
        path,
        "no-range",
        `no ${level.no} is a generated level's: a file's is at most ${GENERATED_FROM - 1}`,
      );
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

function checkDuplicates(levels: Loaded[]): void {
  const byBoard = new Map<string, string>();
  for (const { path, level } of levels) {
    const key = boardKey(level.type, level.data);
    if (key === undefined) continue; // checkLevel said why
    const first = byBoard.get(key);
    if (first !== undefined) {
      fail(path, "duplicate", `the same board as ${first}`);
    } else {
      byBoard.set(key, path);
    }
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
  difficulty: z.string().optional(),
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

// The one published label that changed, by level id: the owner made d-h01 super
// hard on 2026-12-31, before the site was public. Nothing is added here without
// the owner's word.
const RELABELLED: Readonly<Record<string, string>> = { "d-h01": "superhard" };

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
    for (const key of ["type", "no", "added", "difficulty"] as const) {
      if (key === "difficulty" && was.difficulty === undefined) continue;
      if (now.file[key] !== was[key]) {
        const to = key === "difficulty" ? RELABELLED[was.id] : undefined;
        if (to !== undefined && now.file[key] === to) continue;
        fail(
          now.path,
          "base-changed",
          `${key} was ${was[key]}, now ${now.file[key] ?? "missing"} ${vs}: it never changes once published`,
        );
      }
    }
  }
}

// ---- doors -----------------------------------------------------------------

function parseDoors(text: string): string[] | null {
  try {
    return z.array(z.string()).parse(JSON.parse(text));
  } catch {
    return null;
  }
}

function checkDoors(levels: Loaded[]): void {
  for (const { path, level } of levels) {
    if (level.id.startsWith("door-")) {
      fail(path, "door-id", 'an id that starts with "door-" is a door\'s');
    }
  }
  if (!existsSync(join(ROOT, DOORS))) {
    fail(DOORS, "doors", "is missing");
    return;
  }
  const doors = parseDoors(readFileSync(join(ROOT, DOORS), "utf8"));
  if (doors === null) {
    fail(DOORS, "doors", "not a JSON list of level ids");
    return;
  }
  const byId = new Map(levels.map((l) => [l.level.id, l.level]));
  const seen = new Set<string>();
  for (const [i, id] of doors.entries()) {
    const door = `door ${i + 1}, "${id}",`;
    if (seen.has(id)) fail(DOORS, "door-twice", `${door} is there already`);
    seen.add(id);
    const level = byId.get(id);
    if (level === undefined) {
      fail(DOORS, "door-level", `${door} is not a level (or not a valid one)`);
    } else if (level.no === undefined) {
      fail(DOORS, "door-level", `${door} is a level without a number`);
    }
  }
  const without = levels.filter(
    ({ level }) =>
      level.no !== undefined &&
      !seen.has(level.id) &&
      level.difficulty !== "superhard" &&
      typePrice(level.type) === undefined,
  ).length;
  if (without > 0) {
    notice(`${without} level(s) without a door: pnpm levels:stamp adds them`);
  }
  checkBaseDoors(doors);
}

function checkBaseDoors(doors: string[]): void {
  const commit = baseCommit();
  if (commit === null) return;
  const file = git(["cat-file", "blob", `${commit}:${DOORS}`]);
  if (file.status !== 0) {
    notice(`${baseLabel()} has no ${DOORS}: skipping its check`);
    return;
  }
  const base = parseDoors(file.out.toString("utf8"));
  if (base === null) {
    fail(`${baseLabel()}:${DOORS}`, "base", "base doors cannot be read");
    return;
  }
  // Only the first: a door put in or taken out moves every later one.
  const i = base.findIndex((id, at) => doors[at] !== id);
  if (i < 0) return;
  fail(
    DOORS,
    "door-changed",
    `door ${i + 1} was "${base[i]}", now ${i < doors.length ? `"${doors[i]}"` : "missing"} vs ${baseLabel()}: a door never changes, new ones go at the end`,
  );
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
checkDuplicates(levels);
checkBase(levels);
checkDoors(levels);

if (failures.length > 0) {
  console.error(`levels:check: ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`levels:check: OK (${levels.length} levels)`);
