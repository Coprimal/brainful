// The level files on disk and what is derived from them, for the Vite plugin
// (level-data.ts) and `pnpm levels:stamp`. Node only.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DIFFICULTY_ORDER,
  type Level,
  type LevelBody,
  type LevelEntry,
  LevelFile,
} from "../src/core/level.ts";
import { registry } from "../src/core/registry.ts";

/** Every levels/<type>/<id>.json under `root`; throws naming a bad file. */
export function readLevelFiles(
  root: string,
): { path: string; file: LevelFile }[] {
  const dir = join(root, "levels");
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(dir, d.name)).map((f) => [d.name, f]))
    .filter(([, name]) => name.endsWith(".json"))
    .map(([type, name]) => {
      const path = join(dir, type, name);
      try {
        const raw: unknown = JSON.parse(readFileSync(path, "utf8"));
        return { path, file: LevelFile.parse(raw) };
      } catch (e) {
        throw new Error(`levels/${type}/${name}: ${(e as Error).message}`);
      }
    });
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
  for (const { id, type, no, difficulty, added, timeLimit } of levels) {
    // A dev server started before a type was added still lists its levels.
    const entries = byType.get(type) ?? [];
    entries.push({ id, type, no, difficulty, added, timeLimit });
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
