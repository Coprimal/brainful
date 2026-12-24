import type { VerifyResult } from "./common.ts";

// The rules of Shadows: cubes are stacked on the marked cells of a floor, and
// the building's shadow on two walls has to fill two outlines. Pure, no zod, so
// the client can use it.

export const MIN_SIDE = 3;
export const MAX_SIDE = 5;
/** Towers get as high as the floor is wide, and never higher than this. */
export const MAX_HEIGHT = 4;

/** A level's `data` once it has passed `shadow.ts`'s schema. */
export type ShadowData = {
  /** The floor from above: `#` is built on, `.` stays empty. */
  plan: string[];
  /** The tallest tower wanted in each column. */
  front: number[];
  /** The tallest tower wanted in each row. */
  side: number[];
};

/** The fixed part of a level: cell i is (i % n, floor(i / n)). */
export type Board = {
  /** Cells along each side. */
  n: number;
  /** The highest a tower gets. */
  top: number;
  marked: boolean[];
  front: number[];
  side: number[];
};

/** Cubes on every cell; 0 where the floor is not marked. */
export type Heights = readonly number[];

/** The tallest tower of each column and row: the shadows on the two walls. */
export function shadowsOf(
  n: number,
  heights: Heights,
): { front: number[]; side: number[] } {
  const line = (cell: (j: number) => number) =>
    Math.max(...Array.from({ length: n }, (_, j) => heights[cell(j)] ?? 0));
  const each = (cell: (i: number, j: number) => number) =>
    Array.from({ length: n }, (_, i) => line((j) => cell(i, j)));
  return {
    front: each((x, y) => y * n + x),
    side: each((y, x) => y * n + x),
  };
}

const same = (a: readonly number[], b: readonly number[]) =>
  a.every((v, i) => v === b[i]);

/** Whether the building fills both outlines and goes past neither. */
export function fits(board: Board, heights: Heights): boolean {
  const { front, side } = shadowsOf(board.n, heights);
  return same(front, board.front) && same(side, board.side);
}

export const count = (heights: Heights): number =>
  heights.reduce((a, b) => a + b, 0);

/** One cube on every marked cell. */
export const startOf = (board: Board): number[] =>
  board.marked.map((m) => (m ? 1 : 0));

/** The highest a tower may be without a shadow past an outline. */
export const capOf = ({ n, front, side }: Board, cell: number): number =>
  Math.min(front[cell % n] ?? 0, side[Math.floor(cell / n)] ?? 0);

/** The building with the most cubes that goes past no outline. */
export const fullest = (board: Board): number[] =>
  board.marked.map((m, i) => (m ? capOf(board, i) : 0));

const topOf = (n: number) => Math.min(n, MAX_HEIGHT);

const boardOf = ({ plan, front, side }: ShadowData): Board => ({
  n: plan.length,
  top: topOf(plan.length),
  marked: [...plan.join("")].map((c) => c === "#"),
  front,
  side,
});

/**
 * Why `data` is not a playable level, or undefined when it is. Cheap: it runs
 * at every verify. Never throws.
 */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { plan, front, side } = data as Record<string, unknown>;
  if (!Array.isArray(plan)) return "size";
  const n = plan.length;
  if (n < MIN_SIDE || n > MAX_SIDE) return "size";
  if (!plan.every((r) => typeof r === "string" && r.length === n)) {
    return "not-square";
  }
  if (!plan.every((r) => /^[#.]*$/.test(r))) return "bad-character";
  for (const line of [front, side]) {
    if (!Array.isArray(line) || line.length !== n) return "size";
    if (!line.every((v) => Number.isInteger(v) && v >= 1 && v <= topOf(n))) {
      return "bad-height";
    }
  }
  const board = boardOf(data as ShadowData);
  // A column or row with no marked cell casts none of the shadow it has to.
  if (!fits(board, fullest(board))) return "no-building";
  if (fits(board, startOf(board))) return "solved-at-start";
  return undefined;
}

/** The board of a valid level, or null (see `levelProblem`). */
export function parseBoard(data: unknown): Board | null {
  return levelProblem(data) === undefined ? boardOf(data as ShadowData) : null;
}

/** A building as rows of digits, `.` where the floor is not marked. */
export function rowsOf({ n }: Board, heights: Heights): string[] {
  const text = heights.map((h) => (h === 0 ? "." : String(h))).join("");
  return Array.from({ length: n }, (_, y) => text.slice(y * n, y * n + n));
}

/** The building of a submission's rows, or null when it breaks the plan. */
export function heightsOf(board: Board, rows: unknown): number[] | null {
  const { n, top, marked } = board;
  if (!Array.isArray(rows) || rows.length !== n) return null;
  if (!rows.every((r) => typeof r === "string" && r.length === n)) return null;
  const cells = [...rows.join("")];
  const isLegal = cells.every((c, i) =>
    marked[i] ? /^[1-9]$/.test(c) && Number(c) <= top : c === ".",
  );
  return isLegal ? cells.map((c) => (c === "." ? 0 : Number(c))) : null;
}

/** `verify` after parsing; `fewest`: the cubes there are to use. */
export function check(
  board: Board,
  fewest: number,
  rows: unknown,
): VerifyResult {
  const heights = heightsOf(board, rows);
  if (!heights) return { ok: false, reason: "invalid-submission" };
  if (!fits(board, heights)) return { ok: false, reason: "wrong-shadow" };
  return count(heights) === fewest
    ? { ok: true }
    : { ok: false, reason: "too-many-cubes" };
}
