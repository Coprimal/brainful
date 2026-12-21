import type { LevelBody, LevelEntry } from "../../core/level.ts";
import { clientTypes } from "../types/registry.ts";

// The level data the build splits out of levels/ (scripts/level-data.ts):
// fetched when a page needs it, so no page carries every level.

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

/** A type's levels, easy to hard; fetched once per visit. */
export function typeLevels(type: string): Promise<LevelEntry[]> {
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

/** Every level of every type; the same array for the whole visit. */
export function allLevels(): Promise<LevelEntry[]> {
  if (!all) {
    all = Promise.all(Object.keys(clientTypes).map(typeLevels)).then((lists) =>
      lists.flat(),
    );
    all.catch(() => {
      all = undefined;
    });
  }
  return all;
}

/** One level and the ID that follows it; undefined for an unknown ID. */
export function levelBody(id: string): Promise<LevelBody | undefined> {
  return getJson<LevelBody>(`/data/levels/${id}.json`);
}
