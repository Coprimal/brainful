import {
  beside,
  DIRS,
  MAX_SIDE,
  type Move,
  type Room,
  type RoomGame,
} from "../room.ts";

// The rules of Then and Now, without zod so that the client shares them.
//
// One room in two times. One walks and pushes crates as in Crates, one at a
// time and never a pull, and jumps to the other time on the same cell when it
// is free there. A push in the past makes the present anew: every crate then
// stands where it stands in the past, and what was pushed in the present is
// forgotten. A push in the present changes nothing in the past. No crate goes
// onto the flag, in neither time. Won on the flag in the present, where one
// also starts.
//
// A level is a text map, one string for each row: `.` floor, `#` a wall in
// both times, `r` a ruin (a wall then, open now), `t` a sapling (open then, a
// tree now), `S` the start, `F` the flag, `B` a crate.

export const MAX_CRATES = 2;

const CHARS = /^[.#rtSFB]*$/;

export type Era = "then" | "now";
type Dir = (typeof DIRS)[number];

/** A level's `data` once it has passed the schema. */
export type ErasData = { rows: string[] };

/** What stays: cell i is (i % w, floor(i / w)), `cells` as in the map. */
export type Place = Pick<Room, "w" | "h" | "start" | "flag"> & {
  cells: string[];
  crates: number[];
};

/**
 * `then` and `now`: the cell of each crate in that time. A crate keeps its
 * index in both for the whole game, so the view can follow it.
 */
export type State = {
  era: Era;
  at: number;
  then: readonly number[];
  now: readonly number[];
};

/** Biome takes a written-out `then:` for a promise's, so states are made here. */
const stateOf = (
  era: Era,
  at: number,
  then: State["then"],
  now: State["now"],
): State => ({ era, at, then, now });

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { rows } = data as Record<string, unknown>;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_SIDE) {
    return "size";
  }
  if (!rows.every((r) => typeof r === "string")) return "not-text";
  const w = (rows[0] as string).length;
  if (w < 1 || w > MAX_SIDE) return "size";
  if (rows.some((r) => r.length !== w)) return "not-rectangular";
  const text = rows.join("");
  if (!CHARS.test(text)) return "bad-character";
  const count = (char: string) => text.split(char).length - 1;
  if (count("S") !== 1) return "starts";
  if (count("F") !== 1) return "flags";
  if (count("B") < 1) return "no-crate";
  if (count("B") > MAX_CRATES) return "too-many-crates";
  return undefined;
}

/** The place of a level, or null (see `levelProblem`). */
export function parsePlace(data: unknown): Place | null {
  if (levelProblem(data) !== undefined) return null;
  const { rows } = data as ErasData;
  const cells = [...rows.join("")];
  return {
    w: (rows[0] as string).length,
    h: rows.length,
    cells,
    start: cells.indexOf("S"),
    flag: cells.indexOf("F"),
    crates: cells.flatMap((c, i) => (c === "B" ? [i] : [])),
  };
}

type Cells = Pick<Place, "cells">;

/** Whether a sapling has become a tree now: no crate stands on it then. */
export const isTree = (
  { cells }: Cells,
  then: readonly number[],
  cell: number,
): boolean => cells[cell] === "t" && !then.includes(cell);

/** Whether the cell itself is closed in `era`, by a wall, a ruin or a tree. */
export function isBlocked(
  place: Cells,
  era: Era,
  then: readonly number[],
  cell: number,
): boolean {
  const c = place.cells[cell];
  if (c === undefined || c === "#") return true;
  return era === "then" ? c === "r" : isTree(place, then, cell);
}

/**
 * One step in the time one is in, with the crate it pushes, or why it can't:
 * `wall` (the edge, a wall, a ruin or a tree ahead), `crate-blocked` (the crate
 * ahead would hit one of those, another crate or the flag's cell).
 */
export function step(
  place: Place,
  state: State,
  dir: Dir,
): { state: State; pushed: boolean } | { reason: "wall" | "crate-blocked" } {
  const { era, then } = state;
  const at = beside(place, state.at, dir);
  if (isBlocked(place, era, then, at)) return { reason: "wall" };
  const crates = state[era];
  if (!crates.includes(at)) return { state: { ...state, at }, pushed: false };
  const to = beside(place, at, dir);
  if (
    to === place.flag ||
    crates.includes(to) ||
    isBlocked(place, era, then, to)
  ) {
    return { reason: "crate-blocked" };
  }
  const next = crates.map((c) => (c === at ? to : c));
  return {
    // What the past becomes, the present is.
    state: stateOf(era, at, era === "then" ? next : then, next),
    pushed: true,
  };
}

/** The same cell in the other time, or what is in the way there. */
export function jump(
  place: Place,
  state: State,
): State | { reason: "wall" | "tree" | "crate" } {
  const { at, then } = state;
  const era = state.era === "then" ? "now" : "then";
  if (isBlocked(place, era, then, at)) {
    return { reason: place.cells[at] === "t" ? "tree" : "wall" };
  }
  return state[era].includes(at) ? { reason: "crate" } : { ...state, era };
}

/** The game: `U D L R` walk and push, `J` jumps to the other time. */
export function gameOf(place: Place): RoomGame<State> {
  const { start: at, crates } = place;
  // One crate is as good as another, so their order does not count.
  const spots = (cells: readonly number[]) => [...cells].sort().join();
  return {
    start: stateOf("now", at, crates, crates),
    key: (s) => `${s.era} ${s.at} ${spots(s.then)} ${spots(s.now)}`,
    moves: (s) => {
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const r = step(place, s, letter);
        if ("reason" in r) continue;
        const { state, pushed } = r;
        const isUse = pushed && s.era === "then";
        // A hint stops at every push, and at every jump below.
        all.push({ letter, state, isUse, isGoal: pushed && !isUse });
      }
      const state = jump(place, s);
      if (!("reason" in state))
        all.push({ letter: "J", state, isUse: false, isGoal: true });
      return all;
    },
    isWon: (s) => s.era === "now" && s.at === place.flag,
  };
}
