import {
  BASE,
  type Box,
  cellBox,
  type Dir,
  HOME_ANGLE,
  seenShare,
  type View,
} from "./iso.ts";
import type { VerifyResult } from "./types/common.ts";

// What puzzles about a walker in a room of heights share: the map of a level,
// the game a type makes of it, one search and one replay for all of them, and
// what can be seen of the room. No zod and no DOM: the client uses it too.

export const MAX_SIDE = 6;
export const MAX_MOVES = 2_000;
/** Most positions for a level's solution (admin mode and the checks). */
export const SOLVE_BUDGET = 60_000;
/** Most positions while the player waits: a hint, a dead end. */
export const HINT_BUDGET = 10_000;
/** How much smaller than its cell a box is on each side, as drawn. */
export const BOX_INSET = 0.05;

export const DIRS = ["U", "D", "L", "R"] as const satisfies readonly Dir[];

const DX: Record<Dir, number> = { U: 0, D: 0, L: -1, R: 1 };
const DY: Record<Dir, number> = { U: -1, D: 1, L: 0, R: 0 };

// ---- the map ------------------------------------------------------------

/** A level's map as written: heights 0 to 3, and one character for each cell. */
export type RoomData = { ground: string[]; items: string[] };

/** The height of a cell without a floor: too high to walk onto from anywhere. */
export const WELL = Number.POSITIVE_INFINITY;

/**
 * The same, cell by cell: cell i is (i % w, floor(i / w)). `start` and `flag`
 * are the first of theirs, for the types that allow more.
 */
export type Room = {
  w: number;
  h: number;
  ground: number[];
  items: string[];
  start: number;
  flag: number;
};

/** The characters a type puts in its rooms, each with its least and most. */
export type Allowed = Readonly<Record<string, readonly [number, number]>>;

/**
 * Why `data` is no room, or undefined when it is one. `.` is nothing; `S` and
 * `F` are there once unless `allowed` says more, which names the others too.
 * `hasWells`: `.` in `ground` is a cell without a floor. Never throws.
 */
export function roomProblem(
  data: unknown,
  allowed: Allowed,
  hasWells = false,
): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { ground, items } = data as Record<string, unknown>;
  for (const rows of [ground, items]) {
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_SIDE) {
      return "size";
    }
    if (!rows.every((r) => typeof r === "string")) return "not-text";
  }
  const [g, t] = [ground as string[], items as string[]];
  const w = (g[0] as string).length;
  if (w < 1 || w > MAX_SIDE || t.length !== g.length) return "size";
  if ([...g, ...t].some((r) => r.length !== w)) return "not-rectangular";
  const heights = hasWells ? /^[0-3.]*$/ : /^[0-3]*$/;
  if (!g.every((r) => heights.test(r))) return "bad-height";
  const all: Allowed = { S: [1, 1], F: [1, 1], ...allowed };
  const count: Record<string, number> = {};
  for (const c of t.join("")) {
    if (c === ".") continue;
    if (!Object.hasOwn(all, c)) return "bad-character";
    count[c] = (count[c] ?? 0) + 1;
  }
  for (const [c, [least, most]] of Object.entries(all)) {
    const n = count[c] ?? 0;
    if (n < least) return `too-few-${c}`;
    if (n > most) return `too-many-${c}`;
  }
  return undefined;
}

/** The room of a level, or null (see `roomProblem`). */
export function parseRoom(
  data: unknown,
  allowed: Allowed,
  hasWells = false,
): Room | null {
  if (roomProblem(data, allowed, hasWells) !== undefined) return null;
  const { ground, items } = data as RoomData;
  const cells = [...items.join("")];
  return {
    w: (ground[0] as string).length,
    h: ground.length,
    ground: [...ground.join("")].map((c) => (c === "." ? WELL : Number(c))),
    items: cells,
    start: cells.indexOf("S"),
    flag: cells.indexOf("F"),
  };
}

/** The cell one step `dir` from `at`, or -1 out of the room. */
export function beside(
  { w, h }: Pick<Room, "w" | "h">,
  at: number,
  dir: Dir,
): number {
  const x = (at % w) + DX[dir];
  const y = Math.floor(at / w) + DY[dir];
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
}

/** A box one step high; `z` is the height of its foot. */
export type Boxed = { cell: number; z: number };

/** How high one stands on `cell`: on its floor or on the highest box there. */
export const topOf = (
  { ground }: Pick<Room, "ground">,
  boxes: readonly Boxed[],
  cell: number,
): number =>
  boxes.reduce(
    (top, b) => (b.cell === cell ? Math.max(top, b.z + 1) : top),
    ground[cell] ?? 0,
  );

/** The usual way to walk: level, one step up, or down from any height. */
export const canWalk = (from: number, to: number): boolean => to <= from + 1;

// ---- the game -----------------------------------------------------------

export type Move<State> = {
  /** One character: a play is a string of them. */
  letter: string;
  state: State;
  /** It uses what the type is about, not only the feet. */
  isUse: boolean;
  /** It gets something done on the way: a hint stops here as well. */
  isGoal?: boolean;
};

/** What a type makes of a room. `State` is never changed in place. */
export type RoomGame<State> = {
  start: State;
  /** Equal for two states exactly when what can happen next is the same. */
  key: (state: State) => string | number;
  /** Every legal move, no letter twice; a letter not among them is refused. */
  moves: (state: State) => readonly Move<State>[];
  isWon: (state: State) => boolean;
};

export type Solved =
  { kind: "found"; moves: string } | { kind: "none" } | { kind: "unknown" };

/** A cap on the way itself; with it `none` means: no such way. */
export type Within = { moves: number; uses: number };

/**
 * The fewest moves that win from `state`, breadth-first; `none` when there is
 * no way for certain, `unknown` when more than `budget` positions would be
 * stored.
 */
export function search<State>(
  game: RoomGame<State>,
  state: State,
  budget: number,
  within?: Within,
): Solved {
  if (game.isWon(state)) return { kind: "found", moves: "" };
  type Node = { state: State; uses: number; from: Node | null; letter: string };
  // With a cap on uses a position reached with fewer of them is another one.
  const key = (n: Node) =>
    within ? `${n.uses} ${game.key(n.state)}` : game.key(n.state);
  const spell = (last: Node) => {
    let moves = "";
    for (let n: Node | null = last; n; n = n.from) moves = n.letter + moves;
    return moves;
  };
  let ring: Node[] = [{ state, uses: 0, from: null, letter: "" }];
  const seen = new Set(ring.map(key));
  for (let n = 0; ring.length > 0 && n < (within?.moves ?? Infinity); n++) {
    const next: Node[] = [];
    for (const from of ring) {
      for (const m of game.moves(from.state)) {
        const uses = from.uses + (m.isUse ? 1 : 0);
        if (within && uses > within.uses) continue;
        const node = { state: m.state, uses, from, letter: m.letter };
        if (game.isWon(m.state)) return { kind: "found", moves: spell(node) };
        const k = key(node);
        if (seen.has(k)) continue;
        if (seen.size >= budget) return { kind: "unknown" };
        seen.add(k);
        next.push(node);
      }
    }
    ring = next;
  }
  return { kind: "none" };
}

/** The move `letter` from `state`; undefined when it is refused. */
export const moveOf = <State>(
  game: RoomGame<State>,
  state: State,
  letter: string,
): Move<State> | undefined =>
  game.moves(state).find((m) => m.letter === letter);

/** The states of a play, the start first; it ends before a refused move. */
export function replayRoom<State>(
  game: RoomGame<State>,
  moves: string,
): { states: State[]; isLegal: boolean } {
  let state = game.start;
  const states = [state];
  for (const letter of moves) {
    const m = moveOf(game, state, letter);
    if (!m) return { states, isLegal: false };
    state = m.state;
    states.push(state);
  }
  return { states, isLegal: true };
}

/** `verify` after parsing. Legal moves after the win are fine if it ends won. */
export function checkRoom<State>(
  game: RoomGame<State>,
  moves: string,
): VerifyResult {
  if (moves.length > MAX_MOVES) return { ok: false, reason: "too-many-moves" };
  const { states, isLegal } = replayRoom(game, moves);
  if (!isLegal) return { ok: false, reason: "illegal-move" };
  return game.isWon(states[states.length - 1] as State)
    ? { ok: true }
    : { ok: false, reason: "not-solved" };
}

/**
 * For a type's `idle`: whether its level can be won in `game`, the type's own
 * game without what it is about. Not known for certain counts as yes.
 */
export const isIdle = <State>(game: RoomGame<State>): boolean =>
  search(game, game.start, SOLVE_BUDGET).kind !== "none";

// ---- what can be seen ---------------------------------------------------

/** The room at one moment of a play; cells of `ground` may be a `WELL`. */
export type Sight = {
  ground: readonly number[];
  boxes: readonly Boxed[];
  /** Cells that must be seen: walkers, flags, whatever lies in the room. */
  pieces: readonly number[];
  /** The same for parts the player works with: indexes of `boxes`. */
  parts?: readonly number[];
};

/**
 * How well a play can be followed, from the start (the first of `sights`) to
 * its end. A cell counts from half of its top on, a box stands for the cell
 * under it. `never`: at some moment something that must be seen is hidden in
 * all four views. `lost`: at the start it is hidden in the first view. `home`:
 * every cell and part shows in the first view all the time.
 */
export function playSeen(
  { w, h }: Pick<Room, "w" | "h">,
  sights: readonly Sight[],
): "home" | "turned" | "lost" | "never" {
  let isHome = true;
  let isLost = false;
  for (const [n, { ground, boxes, pieces, parts = [] }] of sights.entries()) {
    const cell = (i: number, z0: number, z1: number, inset = 0) =>
      cellBox(i % w, Math.floor(i / w), z0, z1, inset);
    const floors = ground.flatMap((z, i) => (z === WELL ? [] : [i]));
    const all: Box[] = [
      ...floors.map((i) => cell(i, -BASE, ground[i] ?? 0)),
      ...boxes.map((b) => cell(b.cell, b.z, b.z + 1, BOX_INSET)),
    ];
    const top = Math.max(...all.map((b) => b.z1));
    /** What to look at for cell i: its floor, or the highest box on it. */
    const topBox = (i: number) =>
      boxes.reduce(
        (best, b, k) =>
          b.cell === i && b.z + 1 > (all[best]?.z1 ?? Number.NEGATIVE_INFINITY)
            ? floors.length + k
            : best,
        floors.indexOf(i),
      );
    const isSeen = (box: number, quarter: number) => {
      const view: View = { w, h, top, angle: HOME_ANGLE + 90 * quarter };
      return seenShare(view, all, box, "top") >= 0.5;
    };
    const must = [
      ...new Set([
        ...pieces.map(topBox),
        ...parts.map((k) => floors.length + k),
      ]),
    ].filter((box) => !isSeen(box, 0));
    if (must.some((box) => ![1, 2, 3].some((q) => isSeen(box, q))))
      return "never";
    isHome &&= must.length === 0 && floors.every((i) => isSeen(topBox(i), 0));
    if (n === 0) isLost = must.length > 0;
  }
  if (isHome) return "home";
  return isLost ? "lost" : "turned";
}

/**
 * `playSeen` for a room that stays as it is; `needed`: the cells a solution
 * goes over, which may be hidden in the first view.
 */
export function roomSeen(
  { w, h, ground }: Pick<Room, "w" | "h" | "ground">,
  boxes: readonly Boxed[],
  pieces: readonly number[],
  needed: readonly number[],
): "home" | "turned" | "lost" | "never" {
  return playSeen({ w, h }, [
    { ground, boxes, pieces },
    { ground, boxes, pieces: needed },
  ]);
}
