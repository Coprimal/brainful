import { shortestWay } from "../shortest.ts";
import type { VerifyResult } from "./common.ts";

// The rules of the shift type (Shifting Rows) without zod, for `shift.ts`
// (after its schema parse) and the client's view, whose lazy chunk must not
// carry zod: the level guard, the pushes, the shortest way and the check.
//
// A level is two square text maps, one string per row: the start and the
// goal, each cell one of the colors `a`, `b`, `c`. A push moves a whole row or
// column on by one cell; what leaves on one side comes back on the other.

export const MIN_SIDE = 3;
export const MAX_SIDE = 4;
/** Colors of a board by its side: more would be too many arrangements to look
 * at (at most 1,680 on 3x3 and 12,870 on 4x4 this way). */
const MAX_COLORS: Record<number, number> = { 3: 3, 4: 2 };
export const MAX_MOVES = 300;
/** Easy: at most this many pushes. */
export const EASY_MOVES = 2;

/** A level's `data` once it has passed `shift.ts`'s schema. */
export type ShiftData = { rows: string[]; goal: string[] };

/** The color of each cell, row by row. */
export type State = string;
/** Row or column `i`, one cell on: `+` right or down, `-` left or up. */
export type Push = `${"r" | "c"}${number}${"+" | "-"}`;
export type Board = {
  /** Cells on a side. */
  n: number;
  start: State;
  goal: State;
  /** Every push there is; all can be made at any time. */
  pushes: Push[];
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

/** The board of a valid level (see `levelProblem`). */
export function boardOf({ rows, goal }: ShiftData): Board {
  const n = rows.length;
  const pushes = (["r", "c"] as const).flatMap((k) =>
    rows.flatMap((_, i): Push[] => [`${k}${i}+`, `${k}${i}-`]),
  );
  return { n, start: rows.join(""), goal: goal.join(""), pushes };
}

/** The cells of a line (`r0`, `c2`, or a push of it), from its low end on. */
export function lineOf(n: number, line: string): number[] {
  const i = Number(line[1]);
  return Array.from({ length: n }, (_, k) =>
    line[0] === "r" ? i * n + k : k * n + i,
  );
}

/** The board after one push. */
export function after(n: number, s: State, push: Push): State {
  const cells = lineOf(n, push);
  const back = push[2] === "+" ? n - 1 : 1;
  const next = [...s];
  cells.forEach((at, k) => {
    next[at] = s[cells[(k + back) % n] ?? at] ?? "";
  });
  return next.join("");
}

/** The fewest pushes from `s` to the goal, or null when there is no way. */
export const shortest = (b: Board, s: State): Push[] | null =>
  shortestWay(
    s,
    b.goal,
    () => b.pushes,
    (p, m) => after(b.n, p, m),
  );

/** Whether the pushes make the goal. The first fault wins. */
export function check(b: Board, moves: readonly string[]): VerifyResult {
  let s = b.start;
  for (const m of moves) {
    const push = b.pushes.find((p) => p === m);
    if (!push) return { ok: false, reason: "not-a-push" };
    s = after(b.n, s, push);
  }
  return s === b.goal ? { ok: true } : { ok: false, reason: "not-the-goal" };
}
