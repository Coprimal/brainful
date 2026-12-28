// The level files on disk and what is derived from them, for the Vite plugin
// (level-data.ts) and `pnpm levels:stamp`. Node only.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DIFFICULTY_ORDER,
  type Difficulty,
  type Level,
  type LevelBody,
  type LevelEntry,
  type LevelFile,
  LevelSource,
} from "../src/core/level.ts";
import { levelType, registry } from "../src/core/registry.ts";
import { bandOf, guesses } from "../src/core/skill.ts";

/** Each band, then the others from the nearest on, the harder one first. */
const NEAREST: Readonly<Record<Difficulty, readonly Difficulty[]>> = {
  easy: ["easy", "medium", "hard"],
  medium: ["medium", "hard", "easy"],
  hard: ["hard", "medium", "easy"],
};

/**
 * The band nearest to `first` that `checkLevel` accepts for this level. When
 * there is none it is `first`, and `pnpm levels:check` says what is wrong.
 */
export function allowedBand(file: LevelSource, first: Difficulty): Difficulty {
  const lt = levelType(file.type);
  const data = lt?.schema.safeParse(file.data);
  if (!lt || !data?.success) return first;
  const limited = file.timeLimit !== undefined;
  const passes = (band: Difficulty) =>
    (lt.timed === undefined || lt.timed.includes(band) === limited) &&
    (band !== "easy" ||
      (lt.direct?.(data.data) !== false && lt.seen?.(data.data) !== "turned"));
  return NEAREST[first].find(passes) ?? first;
}

/**
 * The files in the same order, each with a band: its own, else the one its
 * `effort` gives it among all levels of its type. So `files` must be all of
 * them, the stamped ones too.
 */
export function withBands(files: readonly LevelSource[]): LevelFile[] {
  const guess = guesses(files);
  return files.map((file) => ({
    ...file,
    difficulty:
      file.difficulty ?? allowedBand(file, bandOf(guess.get(file.id) ?? 0)),
  }));
}

/**
 * Every levels/<type>/<id>.json under `root`, with its band filled in; throws
 * naming a bad file.
 */
export function readLevelFiles(
  root: string,
): { path: string; file: LevelFile }[] {
  const dir = join(root, "levels");
  const found = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(dir, d.name)).map((f) => [d.name, f]))
    .filter(([, name]) => name.endsWith(".json"))
    .map(([type, name]) => {
      const path = join(dir, type, name);
      try {
        const raw: unknown = JSON.parse(readFileSync(path, "utf8"));
        return { path, file: LevelSource.parse(raw) };
      } catch (e) {
        throw new Error(`levels/${type}/${name}: ${(e as Error).message}`);
      }
    });
  const files = withBands(found.map((f) => f.file));
  return found.map(({ path }, i) => ({ path, file: files[i] }));
}

const TYPES = Object.keys(registry);
/** A type's place in play order; one the registry does not know goes last. */
const rank = (type: string) => {
  const i = TYPES.indexOf(type);
  return i < 0 ? TYPES.length : i;
};

/** Play order: the registry's types, each easy to hard, then by number. */
function byPlay(a: LevelFile, b: LevelFile): number {
  const last = Number.MAX_SAFE_INTEGER; // no number yet
  return (
    rank(a.type) - rank(b.type) ||
    DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty] ||
    (a.no ?? last) - (b.no ?? last) ||
    (a.id < b.id ? -1 : 1)
  );
}

/**
 * The files as levels: one without a number gets the next free number of its
 * type and `today`; a stamped one keeps both. In play order.
 */
export function stamp(files: readonly LevelFile[], today: string): Level[] {
  const last = new Map<string, number>();
  for (const { type, no = 0 } of files) {
    last.set(type, Math.max(last.get(type) ?? 0, no));
  }
  return [...files]
    .sort(byPlay)
    .map((file) => {
      if (file.no !== undefined) {
        return { ...file, no: file.no, added: file.added ?? today };
      }
      const no = (last.get(file.type) ?? 0) + 1;
      last.set(file.type, no);
      return { ...file, no, added: today };
    })
    .sort(byPlay);
}

/**
 * The files the client fetches, by path under the site root: one light list
 * per type and one file per level. `levels` must be in play order.
 */
export function dataFiles(levels: readonly Level[]): Map<string, string> {
  const out = new Map<string, string>();
  const byType = new Map<string, LevelEntry[]>(TYPES.map((t) => [t, []]));
  const guessOf = guesses(levels);
  for (const { id, type, no, difficulty, added, timeLimit } of levels) {
    // A dev server started before a type was added still lists its levels.
    const entries = byType.get(type) ?? [];
    const guess = Math.round((guessOf.get(id) ?? 0) * 100) / 100;
    entries.push({ id, type, no, difficulty, added, timeLimit, guess });
    byType.set(type, entries);
  }
  for (const level of levels) {
    const entries = byType.get(level.type) ?? [];
    const i = entries.findIndex((e) => e.id === level.id);
    const body: LevelBody = { level, next: entries[i + 1]?.id };
    out.set(`data/levels/${level.id}.json`, JSON.stringify(body));
  }
  for (const [type, entries] of byType) {
    out.set(`data/types/${type}.json`, JSON.stringify(entries));
  }
  return out;
}
