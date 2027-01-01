import { utcDay } from "../../core/day.ts";
import type { LevelBody, LevelEntry } from "../../core/level.ts";
import { isGenerated } from "../../core/level-id.ts";
import { api, isStatus } from "../api.ts";
import { removeText, storeKey } from "../store/storage.ts";
import { clientTypes } from "../types/registry.ts";
import { GENERATED } from "./generated.ts";

// The level data, fetched when a page needs it, so no page carries every
// level: the hand-made ones as files that the build splits out of levels/
// (scripts/level-data.ts), the generated ones from the server.

// ---- the files --------------------------------------------------------------

/** The JSON at `path`; undefined when there is no such file. */
async function getJson<T>(path: string): Promise<T | undefined> {
  const res = await fetch(path);
  // The site answers an unknown path with its HTML page, not a 404.
  const json = res.headers.get("Content-Type")?.includes("json");
  if (res.status === 404 || (res.ok && !json)) return undefined;
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return (await res.json()) as T;
}

const lists = new Map<string, Promise<LevelEntry[]>>();

/** A type's hand-made levels, easy to hard; fetched once per visit. */
function typeFiles(type: string): Promise<LevelEntry[]> {
  let list = lists.get(type);
  if (!list) {
    list = getJson<LevelEntry[]>(`/data/types/${type}.json`).then(
      (entries) => entries ?? [],
    );
    lists.set(type, list);
    list.catch(() => lists.delete(type)); // a failure is tried again
  }
  return list;
}

let all: Promise<LevelEntry[]> | undefined;

/** Every hand-made level; the same array for the whole visit. */
export function allFiles(): Promise<LevelEntry[]> {
  if (!all) {
    all = Promise.all(Object.keys(clientTypes).map(typeFiles)).then((lists) =>
      lists.flat(),
    );
    all.catch(() => {
      all = undefined;
    });
  }
  return all;
}

// ---- the generated levels ---------------------------------------------------

/** As long as the server lets a browser keep a list. */
const LIST_AGE_MS = 300_000;

/**
 * How old a list is: from another UTC day ("day"), so today's picks must not
 * come from it, or only worth asking for again ("age").
 */
export function staleness(
  loadedAt: number,
  now: number,
): "day" | "age" | undefined {
  if (utcDay(loadedAt) !== utcDay(now)) return "day";
  return Math.abs(now - loadedAt) > LIST_AGE_MS ? "age" : undefined;
}

type Answer = { version: number; levels: LevelEntry[] };
/** `at`: when it was asked for, not when it came, which may be a day later. */
type Part = Answer & { at: number };

const isAnswer = (v: unknown): v is Answer => {
  const { version, levels } = (v ?? {}) as Partial<Answer>;
  return typeof version === "number" && Array.isArray(levels);
};

/** The latest answer for each type. */
const parts = new Map<string, Part>();
const requests = new Map<string, Promise<void>>();

// Earlier versions kept a copy of the list of all types, up to 2 MB.
removeText(storeKey("levels"));

/** Fills `parts`; without an answer, with what there is of today. */
async function ask(type: string): Promise<void> {
  const at = Date.now();
  const path = `/api/levels?type=${encodeURIComponent(type)}`;
  try {
    const answer = await api("GET", path);
    if (!isAnswer(answer)) throw new Error(`${path}: not a list`);
    const { version, levels } = answer;
    parts.set(type, { version, levels, at });
  } catch (e) {
    const now = Date.now();
    const old = parts.get(type);
    // Never the files alone: they are not all of the type's levels.
    if (!old || staleness(old.at, now) === "day") throw e;
    // As if new: a server that fails is not asked again on every play.
    parts.set(type, { ...old, at: now });
  }
}

/**
 * The generated levels of `type`. A list of today that is only old is handed
 * out at once and asked for again behind it.
 */
async function generated(type: string): Promise<Answer> {
  // More than once only when midnight passed during the request.
  for (;;) {
    const kept = parts.get(type);
    const age = kept && staleness(kept.at, Date.now());
    if (kept && !age) return kept;
    let request = requests.get(type);
    if (!request) {
      request = ask(type).finally(() => requests.delete(type));
      requests.set(type, request);
    }
    if (kept && age === "age") {
      request.catch(() => {}); // nobody waits for it
      return kept;
    }
    await request;
  }
}

// ---- both -------------------------------------------------------------------

/** The latest list of each type. */
const merged = new Map<string, Answer>();

const BANDS = ["easy", "medium", "hard", "superhard"] as const;

/**
 * A type's levels, hand-made and generated, easy to hard, then by number: the
 * same array for a version.
 */
export async function typeLevels(type: string): Promise<LevelEntry[]> {
  if (!GENERATED) return typeFiles(type);
  const [handMade] = await Promise.all([typeFiles(type), generated(type)]);
  // Again, for nothing unless the files came after midnight.
  const { version, levels } = await generated(type);
  let list = merged.get(type);
  if (list?.version !== version) {
    const all = [...handMade, ...levels];
    list = {
      version,
      levels: BANDS.flatMap((band) =>
        all.filter((l) => l.difficulty === band).sort((a, b) => a.no - b.no),
      ),
    };
    merged.set(type, list);
  }
  return list.levels;
}

/**
 * One level, and for a hand-made one the ID that follows it; undefined for an
 * unknown ID.
 */
export async function levelBody(id: string): Promise<LevelBody | undefined> {
  if (!GENERATED || !isGenerated(id)) {
    return getJson<LevelBody>(`/data/levels/${id}.json`);
  }
  try {
    return (await api("GET", `/api/levels/${id}`)) as LevelBody;
  } catch (e) {
    if (isStatus(e, 404)) return undefined;
    throw e;
  }
}
