import type { VerifyResult } from "./common.ts";

// The rules of the jump type (Leaps) without zod, for `jump.ts` (after its
// schema parse) and the client's view, whose lazy chunk must not carry zod:
// the level guard, one leap, the replay and the shortest way.
//
// A level is a text map, one string per row (all rows the same length): a
// digit 1 to 6 a cell to leap on from, `*` the goal, `.` no cell; and where
// the piece starts, [column, row]. A leap goes straight, exactly as many cells
// as the number under the piece says. It must land on a cell; what lies
// between does not matter, and a cell may be used again. The level is solved
// when the piece lands on the goal.

export const MIN_SIDE = 3;
export const MAX_SIDE = 7;
export const MAX_MOVES = 100;

export const DIRS = ["U", "D", "L", "R"] as const;
export type Dir = (typeof DIRS)[number];

/** A level's `data` once it has passed `jump.ts`'s schema. */
export type JumpData = { rows: string[]; start: [number, number] };

/** Cell i is (i % w, floor(i / w)). `far[i]`: how far a leap goes from there,
 * 0 on the goal, -1 where there is no cell. */
export type Board = {
  w: number;
  h: number;
  far: readonly number[];
  start: number;
};

const DX: Record<Dir, number> = { U: 0, D: 0, L: -1, R: 1 };
const DY: Record<Dir, number> = { U: -1, D: 1, L: 0, R: 0 };

/** Why `data` is not a playable level, or null when it is. Whether the goal
 * can be reached is `solve`'s to say. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows, start } = data as Record<string, unknown>;
  if (!Array.isArray(rows)) return "no-rows";
  if (rows.length < MIN_SIDE || rows.length > MAX_SIDE) return "row-count";
  const [head] = rows;
  if (typeof head !== "string") return "bad-row";
  const w = head.length;
  if (w < MIN_SIDE || w > MAX_SIDE) return "column-count";
  if (!rows.every((r) => typeof r === "string" && r.length === w))
    return "bad-row";
  const text = rows.join("");
  if (!/^[1-6.*]*$/.test(text)) return "bad-cell";
  if (text.split("*").length !== 2) return "one-goal";
  if (!Array.isArray(start) || start.length !== 2) return "bad-start";
  const [x, y] = start;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return "bad-start";
  if (x < 0 || y < 0 || x >= w || y >= rows.length) return "bad-start";
  return /[1-6]/.test(text[y * w + x] ?? "") ? null : "bad-start";
}

export function parseBoard(data: unknown): Board | null {
  if (levelProblem(data)) return null;
  const { rows, start } = data as JumpData;
  const w = rows[0]?.length ?? 0;
  return {
    w,
    h: rows.length,
    far: [...rows.join("")].map((c) =>
      c === "*" ? 0 : c === "." ? -1 : Number(c),
    ),
    start: start[1] * w + start[0],
  };
}

/** Where a leap `dir` from cell `at` lands, or -1 when it can't be made. */
export function land(b: Board, at: number, dir: Dir): number {
  const far = b.far[at] ?? -1;
  if (far < 1) return -1;
  const x = (at % b.w) + DX[dir] * far;
  const y = Math.floor(at / b.w) + DY[dir] * far;
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return -1;
  const to = y * b.w + x;
  return (b.far[to] ?? -1) < 0 ? -1 : to;
}

export const isGoal = (b: Board, at: number): boolean => b.far[at] === 0;

/** The cells the piece has been on, the start first, or null when one of the
 * leaps can't be made. */
export function replay(b: Board, moves: string): number[] | null {
  if (moves.length > MAX_MOVES) return null;
  const cells = [b.start];
  for (const c of moves) {
    if (!(DIRS as readonly string[]).includes(c)) return null;
    const to = land(b, cells[cells.length - 1] ?? -1, c as Dir);
    if (to < 0) return null;
    cells.push(to);
  }
  return cells;
}

export function check(b: Board, moves: string): VerifyResult {
  const cells = replay(b, moves);
  if (!cells) return { ok: false, reason: "bad-leap" };
  return isGoal(b, cells[cells.length - 1] ?? -1)
    ? { ok: true }
    : { ok: false, reason: "not-the-goal" };
}

/** The fewest leaps from cell `at` to `to` (the goal when left out), or null
 * when there is no way. It looks at every cell at most once. */
export function solve(b: Board, at: number, to?: number): string | null {
  const done = (i: number) => (to === undefined ? isGoal(b, i) : i === to);
  const ways = new Map([[at, ""]]);
  for (const [i, moves] of ways) {
    if (done(i)) return moves;
    for (const dir of DIRS) {
      const next = land(b, i, dir);
      if (next >= 0 && !ways.has(next)) ways.set(next, moves + dir);
    }
  }
  return null;
}

/** An easy level is this few leaps at most. */
const EASY_LEAPS = 3;

/** Easy: a few leaps, and no cell the piece can get to is a trap. */
export function isEasy(b: Board): boolean {
  const way = solve(b, b.start);
  if (way === null || way.length > EASY_LEAPS) return false;
  return b.far.every(
    (_, i) => solve(b, b.start, i) === null || solve(b, i) !== null,
  );
}
