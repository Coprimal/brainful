import type { VerifyResult } from "./common.ts";

// The crate-pushing rules without zod (Crates): the map parser, the level
// guard, one step and the replay, for `push.ts` (after its schema parse),
// the search in `push-solve.ts` and the client's view, whose lazy chunk must
// not carry zod. So "the view does not move" and "verify rejects" are the
// same function, `step`.
//
// A level is a text map, one string per row (all rows the same length):
// `#` wall, `@` the player, `B` a crate, `.` a spot, `*` a crate on a spot,
// `+` the player on a spot, a space for floor. Outside the map counts as
// wall. The player walks one cell at a time; walking into a crate pushes it
// one cell the same way when the cell behind it is free. One crate at a
// time, and never a pull. The level is solved when every spot has a crate.
//
// The guard only reads the map. Whether a level can be solved takes a
// search, which is not run at verify: see `push-solve.ts`.

export const MAX_COLS = 10;
export const MAX_ROWS = 10;
export const MAX_CRATES = 4;
export const MAX_MOVES = 2_000;

export const DIRS = ["U", "D", "L", "R"] as const;
export type Dir = (typeof DIRS)[number];

/** A level's `data` once it has passed `push.ts`'s schema. */
export type PushData = { rows: string[] };

/**
 * The fixed part of a level: cell i is (i % w, floor(i / w)). `start` and
 * `crates` are where the player and the crates begin.
 */
export type Board = {
  w: number;
  h: number;
  walls: boolean[];
  spots: boolean[];
  start: number;
  crates: number[];
};
/**
 * The moving part: the player's cell and each crate's cell. A crate keeps
 * its index for the whole game, so the view can follow it.
 */
export type State = { at: number; crates: number[] };

const DX: Record<Dir, number> = { U: 0, D: 0, L: -1, R: 1 };
const DY: Record<Dir, number> = { U: -1, D: 1, L: 0, R: 0 };
const CHARS = /^[#@B.*+ ]*$/;

const isDir = (c: string): c is Dir => (DIRS as readonly string[]).includes(c);

/** The cell one step `dir` from `at`, or -1 for a wall or off the map. */
export function beside(board: Board, at: number, dir: Dir): number {
  const x = (at % board.w) + DX[dir];
  const y = Math.floor(at / board.w) + DY[dir];
  if (x < 0 || y < 0 || x >= board.w || y >= board.h) return -1;
  const to = y * board.w + x;
  return board.walls[to] ? -1 : to;
}

/**
 * One step: the player moves one cell `dir`, pushing the crate there if any.
 * `pushed` is that crate's cell before the push, or -1 for a plain walk.
 * `{ reason }` when it can't: `wall` (a wall or the map's edge ahead of the
 * player), `crate-blocked` (the crate ahead would hit a wall, the edge or
 * another crate); the view does not move and verify rejects. Never mutates
 * `state`.
 */
export function step(
  board: Board,
  state: State,
  dir: Dir,
): { state: State; pushed: number } | { reason: "wall" | "crate-blocked" } {
  const to = beside(board, state.at, dir);
  if (to < 0) return { reason: "wall" };
  const k = state.crates.indexOf(to);
  if (k < 0) return { state: { at: to, crates: state.crates }, pushed: -1 };
  const next = beside(board, to, dir);
  if (next < 0 || state.crates.includes(next)) {
    return { reason: "crate-blocked" };
  }
  const crates = state.crates.slice();
  crates[k] = next;
  return { state: { at: to, crates }, pushed: to };
}

/**
 * Why `data` is not a playable level, or undefined when it is: an object
 * (`not-an-object`) whose `rows` are 1 to MAX_ROWS strings (`size`,
 * `not-text`) of the same 1 to MAX_COLS length (`size`, `not-rectangular`)
 * of map characters only (`bad-character`); exactly one player (`players`);
 * 1 to MAX_CRATES crates (`no-crate`, `too-many-crates`) and as many spots
 * (`spots-not-crates`); a crate still off its spot (`already-solved`). It
 * does not say whether the level can be solved. Cheap: it runs at every
 * verify. Never throws.
 */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { rows } = data as Record<string, unknown>;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_ROWS) {
    return "size";
  }
  if (!rows.every((r) => typeof r === "string")) return "not-text";
  const w = (rows[0] as string).length;
  if (w < 1 || w > MAX_COLS) return "size";
  if (!rows.every((r) => (r as string).length === w)) return "not-rectangular";
  const text = rows.join("");
  if (!CHARS.test(text)) return "bad-character";
  const count = (chars: string) =>
    [...text].filter((c) => chars.includes(c)).length;
  if (count("@+") !== 1) return "players";
  const crates = count("B*");
  if (crates < 1) return "no-crate";
  if (crates > MAX_CRATES) return "too-many-crates";
  if (count(".*+") !== crates) return "spots-not-crates";
  if (count("B") === 0) return "already-solved";
  return undefined;
}

/** The board of a valid map, or null (see `levelProblem`). */
export function parseBoard(data: unknown): Board | null {
  if (levelProblem(data) !== undefined) return null;
  const { rows } = data as PushData;
  const cells = [...rows.join("")];
  return {
    w: rows[0].length,
    h: rows.length,
    walls: cells.map((c) => c === "#"),
    spots: cells.map((c) => ".*+".includes(c)),
    start: cells.findIndex((c) => "@+".includes(c)),
    crates: cells.flatMap((c, i) => ("B*".includes(c) ? [i] : [])),
  };
}

/** The player and the crates where the map puts them. */
export const startOf = (board: Board): State => ({
  at: board.start,
  crates: board.crates.slice(),
});

/** Whether every spot has a crate (there are as many spots as crates). */
export const isSolved = (board: Board, state: State): boolean =>
  state.crates.every((c) => board.spots[c]);

/**
 * Replays `moves` from the start: the state after them, or why they can't be
 * played on this level: `invalid-submission` (a character that is not U, D,
 * L or R), then the step's own reason. The first fault wins.
 */
export function replay(
  board: Board,
  moves: string,
): { state: State } | { reason: string } {
  let state = startOf(board);
  for (const c of moves) {
    if (!isDir(c)) return { reason: "invalid-submission" };
    const r = step(board, state, c);
    if ("reason" in r) return r;
    state = r.state;
  }
  return { state };
}

/**
 * `verify` after parsing: `too-many-moves` (more than MAX_MOVES, before the
 * replay), then the replay's fault, then `not-solved` (a spot without a
 * crate at the end). Moves after the win are fine as long as they are legal
 * and it ends solved.
 */
export function check(board: Board, moves: string): VerifyResult {
  if (moves.length > MAX_MOVES) return { ok: false, reason: "too-many-moves" };
  const r = replay(board, moves);
  if ("reason" in r) return { ok: false, reason: r.reason };
  return isSolved(board, r.state)
    ? { ok: true }
    : { ok: false, reason: "not-solved" };
}
