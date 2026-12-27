import type { VerifyResult } from "./common.ts";

// The maze rules without zod (Maze and Timed Gates): the map parser, the level
// guard (with its reachability search), one step and the replay, for `maze.ts`
// and `gates.ts` (after their schema parse) and for the client's maze board,
// whose lazy chunk must not carry zod. So "the view does not move" and "verify
// rejects" are the same function, `step`.
//
// A level is a text map, one string per row (all rows the same length):
// `#` wall, `.` path, `S` the walker's start, `E` the exit, a lower-case
// key letter (KEYS: `a` to `d`) a key, the same letter in upper case a door
// of that key's colour. Each key colour appears at
// most once as a key; a door needs its key somewhere on the map. Walking
// onto a key picks it up for good; a door is open while its key is held
// (so at once, everywhere), closed otherwise. Outside the map is never
// walkable. Start, exit and picked keys are path.
//
// A level of Timed Gates also has a clock, which counts the steps: digit `d`
// on the map is then `clock[d - 1]`, a gate or an hourglass. The step now taken
// has the number clock + 1; a gate `{ until: n }` lets in steps up to n, a gate
// `{ from: n }` steps from n on. Only entering counts: nothing happens to who
// stands in a gate that shuts. Stepping onto an hourglass `{ set: n }` makes
// the clock n, as often as one likes.
//
// Whether the exit can be reached is exact and cheap: a breadth-first
// search over (cell, keys held), at most MAX_COLS × MAX_ROWS × 2^KEYS.length
// = 192 × 16 = 3,072 states of 4 steps each, so it runs at every verify. With
// a clock its time is part of the state, up to the largest number of the level
// (all later times are alike): at most MAX_CLOCK + 1 = 41 times as many.

export const MAX_COLS = 16;
export const MAX_ROWS = 12;
export const MAX_MOVES = 2_000;
/** The key letters, one bit each (a door is the same letter, upper case). */
export const KEYS = "abcd";
export const DOORS = KEYS.toUpperCase();
/** The most gates and hourglasses that differ: one digit each, 1 to 9. */
export const MAX_ENTRIES = 9;
/** The largest number on a gate or an hourglass: it bounds the search. */
export const MAX_CLOCK = 40;

export const DIRS = ["U", "D", "L", "R"] as const;
export type Dir = (typeof DIRS)[number];

/** A gate that shuts after step n or opens at it, or an hourglass. */
export type ClockEntry = { until: number } | { from: number } | { set: number };

/** A level's `data` once it has passed `maze.ts`'s schema. */
export type MazeData = { rows: string[] };
/** The same after `gates.ts`'s schema. */
export type GatesData = MazeData & { clock: ClockEntry[] };

/**
 * The fixed part of a maze: cell i is (i % w, floor(i / w)). `key[i]` and
 * `door[i]` are the colour index (KEYS) on that cell, or -1; `until[i]`,
 * `from[i]` and `set[i]` the number of the gate or hourglass there, or -1.
 * `last` is the largest of these numbers, 0 without a clock.
 */
export type Maze = {
  w: number;
  h: number;
  walls: boolean[];
  key: number[];
  door: number[];
  until: number[];
  from: number[];
  set: number[];
  last: number;
  start: number;
  exit: number;
};
/**
 * The moving part: the walker's cell, the keys held (one bit each) and the
 * steps since the start, or since the last hourglass on from its number.
 */
export type State = { at: number; held: number; clock: number };

const DX: Record<Dir, number> = { U: 0, D: 0, L: -1, R: 1 };
const DY: Record<Dir, number> = { U: -1, D: 1, L: 0, R: 0 };
const CHARS = new RegExp(`^[#.SE${KEYS}${DOORS}1-${MAX_ENTRIES}]*$`);
const KEY_SETS = 1 << KEYS.length;

/** The colour index of a key letter or a door letter, or -1. */
export const keyOf = (c: string): number => KEYS.indexOf(c);
export const doorOf = (c: string): number => DOORS.indexOf(c);

const isDir = (c: string): c is Dir => (DIRS as readonly string[]).includes(c);

/** Whether `held` has colour `k`'s key. */
export const holds = (held: number, k: number): boolean =>
  k >= 0 && (held & (1 << k)) !== 0;

/** The cell one step `dir` from `at`, or -1 off the map. */
export function beside(w: number, h: number, at: number, dir: Dir): number {
  const x = (at % w) + DX[dir];
  const y = Math.floor(at / w) + DY[dir];
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
}

/** The maze of data already known to be sound, but for a way to the exit. */
function build({ rows, clock = [] }: MazeData & Partial<GatesData>): Maze {
  const cells = [...rows.join("")];
  const entries = cells.map((c) => clock[Number(c) - 1]);
  return {
    w: rows[0].length,
    h: rows.length,
    walls: cells.map((c) => c === "#"),
    key: cells.map(keyOf),
    door: cells.map(doorOf),
    until: entries.map((e) => (e && "until" in e ? e.until : -1)),
    from: entries.map((e) => (e && "from" in e ? e.from : -1)),
    set: entries.map((e) => (e && "set" in e ? e.set : -1)),
    last: Math.max(0, ...clock.flatMap((e) => Object.values(e))),
    start: cells.indexOf("S"),
    exit: cells.indexOf("E"),
  };
}

/**
 * One step: the walker moves one cell `dir`, picking up a key or turning an
 * hourglass there. `{ reason }` when it can't: `off-map` (the map's edge),
 * `wall` (a `#` cell), `door-locked` (a door whose key is not held),
 * `gate-shut` (a gate that does not let this step in); the view does not move
 * and verify rejects. Never mutates `state`.
 */
export function step(
  maze: Maze,
  state: State,
  dir: Dir,
):
  | { state: State }
  | { reason: "off-map" | "wall" | "door-locked" | "gate-shut" } {
  const to = beside(maze.w, maze.h, state.at, dir);
  if (to < 0) return { reason: "off-map" };
  if (maze.walls[to]) return { reason: "wall" };
  const door = maze.door[to];
  if (door >= 0 && !holds(state.held, door)) return { reason: "door-locked" };
  const n = state.clock + 1;
  const until = maze.until[to];
  if ((until >= 0 && n > until) || n < maze.from[to]) {
    return { reason: "gate-shut" };
  }
  const key = maze.key[to];
  const held = key >= 0 ? state.held | (1 << key) : state.held;
  const set = maze.set[to];
  return { state: { at: to, held, clock: set >= 0 ? set : n } };
}

/**
 * A number for the state, the same for two states only when all steps from
 * them are alike: past `last` no gate changes any more.
 */
export const stateKey = (maze: Maze, { at, held, clock }: State): number =>
  (at * KEY_SETS + held) * (maze.last + 1) + Math.min(clock, maze.last);

/**
 * A shortest walk from the start to the exit, or null when there is none: a
 * breadth-first search over (cell, keys held, clock), at most
 * w·h·2^KEYS.length·(last + 1) states (see above).
 */
export function shortestWalk(maze: Maze): string | null {
  const seen = new Uint8Array(maze.w * maze.h * KEY_SETS * (maze.last + 1));
  let ring: { s: State; moves: string }[] = [{ s: startOf(maze), moves: "" }];
  seen[stateKey(maze, startOf(maze))] = 1;
  while (ring.length > 0) {
    const next: typeof ring = [];
    for (const { s, moves } of ring) {
      if (s.at === maze.exit) return moves;
      for (const dir of DIRS) {
        const r = step(maze, s, dir);
        if (!("state" in r)) continue;
        const k = stateKey(maze, r.state);
        if (seen[k]) continue;
        seen[k] = 1;
        next.push({ s: r.state, moves: moves + dir });
      }
    }
    ring = next;
  }
  return null;
}

/** Whether `entry` is one gate or hourglass; the clock can be set to 0. */
function isClockEntry(entry: unknown): entry is ClockEntry {
  if (typeof entry !== "object" || entry === null) return false;
  const [[kind, n] = [], ...more] = Object.entries(entry);
  if (more.length > 0 || !Number.isInteger(n) || n > MAX_CLOCK) return false;
  return kind === "set"
    ? n >= 0
    : (kind === "until" || kind === "from") && n > 0;
}

/**
 * Why `data` is not a playable level, or undefined when it is: an object
 * (`not-an-object`) whose `rows` are 1 to MAX_ROWS strings (`size`,
 * `not-text`) of the same 1 to MAX_COLS length (`size`, `not-rectangular`)
 * of map characters only (`bad-character`); exactly one `S` (`starts`) and
 * one `E` (`exits`); each key colour at most once as a key
 * (`duplicate-key`); every door's key somewhere on the map
 * (`door-without-key`); no `clock`, or 1 to MAX_ENTRIES (`clock`) gates and
 * hourglasses of one number up to MAX_CLOCK (`clock-entry`), each of them on
 * the map (`entry-without-cell`) and no other digit there
 * (`digit-without-entry`); the exit reachable (`unreachable`, the search
 * above). Cheap: it runs at every verify. Never throws.
 */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { rows, clock } = data as Record<string, unknown>;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_ROWS) {
    return "size";
  }
  if (!rows.every((r) => typeof r === "string")) return "not-text";
  const w = (rows[0] as string).length;
  if (w < 1 || w > MAX_COLS) return "size";
  if (!rows.every((r) => (r as string).length === w)) return "not-rectangular";
  const text = rows.join("");
  if (!CHARS.test(text)) return "bad-character";
  const count = (c: string) => text.split(c).length - 1;
  if (count("S") !== 1) return "starts";
  if (count("E") !== 1) return "exits";
  for (const k of KEYS) if (count(k) > 1) return "duplicate-key";
  for (const k of KEYS) {
    if (count(k.toUpperCase()) > 0 && count(k) === 0) {
      return "door-without-key";
    }
  }
  const entries = clock === undefined ? [] : clock;
  if (!Array.isArray(entries) || entries.length > MAX_ENTRIES) return "clock";
  // An empty list would be the same board with another stored text.
  if (clock !== undefined && entries.length === 0) return "clock";
  // Spread, so that a hole in the list is no entry.
  if (![...entries].every(isClockEntry)) return "clock-entry";
  for (let d = 1; d <= MAX_ENTRIES; d++) {
    const isOnMap = count(`${d}`) > 0;
    if (isOnMap && d > entries.length) return "digit-without-entry";
    if (!isOnMap && d <= entries.length) return "entry-without-cell";
  }
  if (shortestWalk(build(data as MazeData)) === null) return "unreachable";
  return undefined;
}

/** The maze of a valid map, or null (see `levelProblem`). */
export function parseMaze(data: unknown): Maze | null {
  if (levelProblem(data) !== undefined) return null;
  return build(data as MazeData);
}

/** The walker's start. */
export const startOf = (maze: Maze): State => ({
  at: maze.start,
  held: 0,
  clock: 0,
});

/**
 * Replays `moves` from the start: the state after them, or why they are no
 * walk of this level: `invalid-submission` (a character that is not U, D,
 * L or R), then the step's own reason. The first fault wins.
 */
export function replay(
  maze: Maze,
  moves: string,
): { state: State } | { reason: string } {
  let state = startOf(maze);
  for (const c of moves) {
    if (!isDir(c)) return { reason: "invalid-submission" };
    const r = step(maze, state, c);
    if ("reason" in r) return r;
    state = r.state;
  }
  return { state };
}

/**
 * `verify` after parsing: `too-many-moves` (more than MAX_MOVES, before
 * the replay), then the replay's fault, then `not-exit` (the walk does not
 * end on the exit). Moves after reaching the exit are fine as long as they
 * are legal and the walk ends on it.
 */
export function check(maze: Maze, moves: string): VerifyResult {
  if (moves.length > MAX_MOVES) return { ok: false, reason: "too-many-moves" };
  const r = replay(maze, moves);
  if ("reason" in r) return { ok: false, reason: r.reason };
  return r.state.at === maze.exit
    ? { ok: true }
    : { ok: false, reason: "not-exit" };
}
