// Checks levels/ before they ship. Run as `node scripts/check-levels.ts`
// (Node strips the types). Reads level files from disk: levels/index.ts needs
// Vite's import.meta.glob.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { type ZodError, z } from "zod";
import {
  DIFFICULTY_ORDER,
  Level,
  LevelId,
  Manifest,
} from "../src/core/level.ts";
import { levelType } from "../src/core/registry.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MANIFEST = "levels/manifest.json";
// pnpm runs scripts from the package root; INIT_CWD is where the user was.
const CWD = process.env.INIT_CWD ?? process.cwd();

const USAGE = `Usage:
  pnpm levels:check    check levels and the manifest

Checks: every level file against the envelope and its type's schema; no key
the schema does not know (anywhere in the level, \`data\` included); only
regular files (no symlinks); levels/<type>/<id>.json matches its type and id;
unique IDs; each level's \`no\` unique within its type; every file is in one
track of the manifest, a track of its own type, and every manifest entry has
a file; difficulty never decreases along a
track; \`timeLimit\` only on a type that allows it; a type with a \`unique\`
hook needs exactly one solution; hints (optional) are 1-3 {en, vi} of at most
200 characters each; against the base, no level ID or track is removed,
tracks keep their order (new tracks only at the end) and the base's levels
keep their order inside each track (new levels may be inserted anywhere; a
base manifest in the old {levels} shape is checked only for removed IDs).

Base: the manifest from $BASE_MANIFEST_FILE when set, otherwise from git
\${BASE_REF:-HEAD}. When $CI is set, BASE_REF is required (HEAD would compare
a PR against itself). No git, an all-zeros ref, or a base without the
manifest skips that check with a notice.`;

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

const StrictLevel = z.strictObject(Level.shape);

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

type Loaded = { path: string; level: Level };

function checkType(path: string, level: Level, raw: unknown): void {
  const lt = levelType(level.type);
  if (lt === undefined) {
    fail(path, "type", `unknown level type "${level.type}"`);
    return;
  }
  if (level.timeLimit !== undefined && !lt.allowsTimeLimit) {
    fail(path, "time-limit", `type "${level.type}" does not allow timeLimit`);
  }
  const data = lt.schema.safeParse(level.data);
  if (!data.success) {
    fail(path, "data-schema", issues(data.error));
    return;
  }
  scanUnknown(path, raw, { ...level, data: data.data }, "$");
  if (lt.unique !== undefined) {
    const result = lt.unique(data.data);
    if (result !== "unique") {
      fail(
        path,
        "unique",
        `the level must have exactly one solution, got: ${result}`,
      );
    }
  }
}

function loadLevels(): { levels: Loaded[]; manifest?: Manifest } {
  const levels: Loaded[] = [];
  let manifest: Manifest | undefined;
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
    if (e.path === MANIFEST) {
      const m = Manifest.safeParse(raw);
      if (m.success) manifest = m.data;
      else fail(e.path, "manifest-schema", issues(m.error));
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
  if (manifest === undefined && !existsSync(join(ROOT, MANIFEST))) {
    fail(MANIFEST, "manifest", "missing");
  }
  return { levels, manifest };
}

function checkIds(levels: Loaded[], manifest: Manifest | undefined): void {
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
  for (const { path, level } of levels) {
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
  if (manifest === undefined) return;
  const listed = new Set(manifest.tracks.flatMap((t) => t.levels));
  for (const [id, path] of byId) {
    if (!listed.has(id))
      fail(path, "manifest", `"${id}" is not in ${MANIFEST}`);
  }
  for (const id of listed) {
    if (!byId.has(id))
      fail(MANIFEST, "manifest", `"${id}" has no valid level file`);
  }
}

/** Track types and difficulty order along each track. */
function checkTracks(levels: Loaded[], manifest: Manifest | undefined): void {
  if (manifest === undefined) return;
  const byId = new Map(levels.map((l) => [l.level.id, l]));
  for (const track of manifest.tracks) {
    let prev: Level | undefined;
    for (const id of track.levels) {
      const l = byId.get(id);
      if (l === undefined) continue; // checkIds reports it
      if (l.level.type !== track.type) {
        fail(
          l.path,
          "track",
          `in track "${track.type}" but its type is "${l.level.type}"`,
        );
      }
      if (
        prev !== undefined &&
        DIFFICULTY_ORDER[l.level.difficulty] < DIFFICULTY_ORDER[prev.difficulty]
      ) {
        fail(
          MANIFEST,
          "difficulty-order",
          `track "${track.type}": "${id}" (difficulty ${l.level.difficulty}) comes after "${prev.id}" (difficulty ${prev.difficulty})`,
        );
      }
      prev = l.level;
    }
  }
}

// ---- git base --------------------------------------------------------------

type Git = { missing: boolean; status: number | null; out: Buffer };

function git(args: string[]): Git {
  const r = spawnSync("git", args, { cwd: ROOT, stdio: "pipe" });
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

// A manifest in the shape before tracks: checked only for removed IDs.
const OldManifest = z.object({ levels: z.array(LevelId) });

type BaseManifest = { tracks: Manifest["tracks"] | null; ids: string[] };

function readBaseManifest(): (BaseManifest & { label: string }) | null {
  const file = process.env.BASE_MANIFEST_FILE;
  let text: string;
  let label: string;
  if (file) {
    label = file;
    try {
      text = readFileSync(resolve(CWD, file), "utf8");
    } catch {
      fail(`BASE_MANIFEST_FILE=${file}`, "base", "cannot be read");
      return null;
    }
  } else {
    const commit = baseCommit();
    if (commit === null) return null;
    label = `${baseLabel()}:${MANIFEST}`;
    const r = git(["show", `${commit}:${MANIFEST}`]);
    if (r.status !== 0) {
      notice(`${baseLabel()} has no ${MANIFEST}: skipping the base checks`);
      return null;
    }
    text = r.out.toString("utf8");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    fail(label, "base", "base manifest is not valid JSON");
    return null;
  }
  const m = Manifest.safeParse(raw);
  if (m.success) {
    const { tracks } = m.data;
    return { tracks, ids: tracks.flatMap((t) => t.levels), label };
  }
  const old = OldManifest.safeParse(raw);
  if (old.success) return { tracks: null, ids: old.data.levels, label };
  fail(label, "base", `base manifest is invalid: ${issues(m.error)}`);
  return null;
}

/** True when `sub` appears in `list` in the same order (gaps allowed). */
function isSubsequence(sub: readonly string[], list: readonly string[]) {
  let i = 0;
  for (const id of list) if (id === sub[i]) i++;
  return i === sub.length;
}

function checkBase(manifest: Manifest | undefined): void {
  const base = readBaseManifest();
  if (base === null || manifest === undefined) return;
  const vs = `vs ${base.label}`;
  const now = new Set(manifest.tracks.flatMap((t) => t.levels));
  for (const id of base.ids) {
    if (!now.has(id)) {
      fail(MANIFEST, "base-removed", `level "${id}" was removed ${vs}`);
    }
  }
  if (base.tracks === null) return;
  base.tracks.forEach((was, i) => {
    const track = manifest.tracks[i];
    if (track?.type !== was.type) {
      fail(
        MANIFEST,
        "base-tracks",
        `track ${i} was "${was.type}", now ${track ? `"${track.type}"` : "missing"} ${vs}: tracks are never removed or reordered, new ones go at the end`,
      );
    } else if (!isSubsequence(was.levels, track.levels)) {
      fail(
        MANIFEST,
        "base-order",
        `track "${was.type}": the levels [${was.levels.join(", ")}] must stay in it in this order ${vs} (insertions are fine)`,
      );
    }
  });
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

const { levels, manifest } = loadLevels();
checkIds(levels, manifest);
checkTracks(levels, manifest);
checkBase(manifest);

if (failures.length > 0) {
  console.error(`levels:check: ${failures.length} problem(s):`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
const trackCount = manifest?.tracks.length ?? 0;
console.log(`levels:check: OK (${levels.length} levels, ${trackCount} tracks)`);
