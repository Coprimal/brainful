import { shortestWay } from "./shortest.ts";
import type { VerifyResult } from "./types/common.ts";

// Boards to make look like a picture, for the types whose moves shuffle the
// colors of a small square: the level guard, the shortest way, the check and
// what an easy level is. No zod, no DOM.
//
// A level is two square text maps, one string per row: the start and the
// goal, each cell one of the colors `a`, `b`, `c`.

const MIN_SIDE = 3;
export const MAX_SIDE = 4;
/** Colors of a board by its side: more would be too many arrangements to look
 * at (at most 1,680 on 3x3 and 12,870 on 4x4 this way). */
const MAX_COLORS: Record<number, number> = { 3: 3, 4: 2 };
export const MAX_MOVES = 300;
/** Easy: at most this many moves. */
const EASY_MOVES = 2;

/** A level's `data` once it has passed its type's schema. */
export type PictureData = { rows: string[]; goal: string[] };

/** The color of each cell, row by row. */
export type State = string;
/** What is moved (`r0`, `11`), and which way. */
export type Move = `${string}${"+" | "-"}`;
export type Board = {
  /** Cells on a side. */
  n: number;
  start: State;
  goal: State;
  /** Every move there is; all can be made at any time. */
  moves: Move[];
  /** The board after one of them. */
  after: (s: State, move: Move) => State;
};

const isMap = (rows: unknown): rows is string[] =>
  Array.isArray(rows) &&
  rows.length >= MIN_SIDE &&
  rows.length <= MAX_SIDE &&
  rows.every(
    (r) =>
      typeof r === "string" && r.length === rows.length && /^[abc]*$/.test(r),
  );

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows, goal } = data as Record<string, unknown>;
  if (!isMap(rows) || !isMap(goal)) return "bad-map";
  if (rows.length !== goal.length) return "other-size";
  const [from, to] = [rows.join(""), goal.join("")];
  const colors = new Set(from).size;
  if (colors < 2 || colors > (MAX_COLORS[rows.length] ?? 0)) return "colors";
  if ([...from].sort().join("") !== [...to].sort().join(""))
    return "other-colors";
  return from === to ? "solved" : null;
}

/** The fewest moves from `s` to the goal, or null when there is no way. */
export const shortest = (b: Board, s: State): Move[] | null =>
  shortestWay(s, b.goal, () => b.moves, b.after);

/** Whether the moves make the goal. The first fault wins. */
export function check(b: Board, moves: readonly string[]): VerifyResult {
  let s = b.start;
  for (const m of moves) {
    const move = b.moves.find((p) => p === m);
    if (!move) return { ok: false, reason: "not-a-move" };
    s = b.after(s, move);
  }
  return s === b.goal ? { ok: true } : { ok: false, reason: "not-the-goal" };
}

/** Easy: a move or two away, and the move that puts the most cells right is
 * always a good one. */
export function isEasy(b: Board): boolean {
  const far = shortest(b, b.start)?.length;
  if (far === undefined || far > EASY_MOVES) return false;
  const next = b.moves.map((m) => b.after(b.start, m));
  const fit = next.map((s) => [...s].filter((c, i) => c === b.goal[i]).length);
  const most = Math.max(...fit);
  return next.every(
    (s, i) => fit[i] !== most || shortest(b, s)?.length === far - 1,
  );
}
