import { utcDay } from "../../core/day.ts";
import type { LevelBody, LevelEntry } from "../../core/level.ts";
import { isGenerated } from "../../core/level-id.ts";
import { api, isStatus } from "../api.ts";
import { parseJson, readText, storeKey, writeText } from "../store/storage.ts";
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

/** In place of a type: the levels of all types. */
const ALL = "";
/** The latest answer for each type asked about, and for `ALL`. */
const parts = new Map<string, Part>();
const requests = new Map<string, Promise<void>>();

/** The latest answer for `ALL`, with its UTC day: for when the server fails. */
const COPY_KEY = storeKey("levels");

function copyOf(day: string): Answer | undefined {
  const copy = parseJson(readText(COPY_KEY));
  return isAnswer(copy) && (copy as { day?: unknown }).day === day
    ? copy
    : undefined;
}

/** Fills `parts`; without an answer, with what there is of today. */
async function ask(type: string): Promise<void> {
  const at = Date.now();
  const query = type === ALL ? "" : `?type=${encodeURIComponent(type)}`;
  try {
    const answer = await api("GET", `/api/levels${query}`);
    if (!isAnswer(answer)) throw new Error("/api/levels: not a list");
    const { version, levels } = answer;
    if (type === ALL) {
      parts.clear(); // it has every type, and is newer
      writeText(COPY_KEY, JSON.stringify({ day: utcDay(at), version, levels }));
    }
    parts.set(type, { version, levels, at });
  } catch (e) {
    const now = Date.now();
    const old =
      [parts.get(type), parts.get(ALL)].find(
        (part) => part && staleness(part.at, now) !== "day",
      ) ?? copyOf(utcDay(now));
    // Never the files alone: a pick from half the levels would be a wrong one.
    if (!old) throw e;
    // As if new: a server that fails is not asked again on every play.
    parts.set(type, { ...old, at: now });
  }
}

/**
 * The generated levels, at least those of `type`. A list of today that is only
 * old is handed out at once and asked for again behind it, unless `renew`.
 */
async function generated(type: string, renew = false): Promise<Part> {
  // More than once only when midnight passed during the request.
  for (;;) {
    const now = Date.now();
    // The type's own first: an answer for `ALL` clears it, so it is newer.
    const kept = [parts.get(type), parts.get(ALL)];
    const fresh = kept.find((part) => part && !staleness(part.at, now));
    if (fresh) return fresh;
    let request = requests.get(ALL) ?? requests.get(type);
    if (!request) {
      request = ask(type).finally(() => requests.delete(type));
      requests.set(type, request);
    }
    const old = kept.find((part) => part && staleness(part.at, now) === "age");
    if (old && !renew) {
      request.catch(() => {}); // nobody waits for it
      return old;
    }
    await request;
  }
}

// ---- both -------------------------------------------------------------------

/** The latest list of each type, and of `ALL`. */
const merged = new Map<string, Answer>();

/** The hand-made and the generated levels: the same array for a version. */
async function merge(
  type: string,
  files: Promise<LevelEntry[]>,
  arrange: (all: LevelEntry[]) => LevelEntry[],
  renew = false,
): Promise<{ levels: LevelEntry[]; at: number }> {
  const [handMade] = await Promise.all([files, generated(type, renew)]);
  // Again, for nothing unless the files came after midnight.
  const { version, levels, at } = await generated(type);
  let list = merged.get(type);
  if (list?.version !== version) {
    list = { version, levels: arrange([...handMade, ...levels]) };
    merged.set(type, list);
  }
  return { levels: list.levels, at };
}

const BANDS = ["easy", "medium", "hard", "superhard"] as const;

/** A type's levels, easy to hard, then by number. */
export async function typeLevels(type: string): Promise<LevelEntry[]> {
  if (!GENERATED) return typeFiles(type);
  const { levels } = await merge(type, typeFiles(type), (all) =>
    BANDS.flatMap((band) =>
      all
        .filter((l) => l.type === type && l.difficulty === band)
        .sort((a, b) => a.no - b.no),
    ),
  );
  return levels;
}

/**
 * Every level of every type, and when the generated ones were asked for.
 * `renew`: waits for the new list when the one of today is old.
 */
export async function datedLevels(renew = false): Promise<{
  levels: LevelEntry[];
  at: number;
}> {
  return GENERATED
    ? merge(ALL, allFiles(), (all) => all, renew)
    : { levels: await allFiles(), at: Date.now() };
}

/** Every level of every type; the same array while there are no new ones. */
export async function allLevels(): Promise<LevelEntry[]> {
  return (await datedLevels()).levels;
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
