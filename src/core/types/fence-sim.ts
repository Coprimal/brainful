import type { VerifyResult } from "./common.ts";

// The fence rules without zod: the edges of a board, the level guard, the
// loop and number checks, shared by `fence.ts` and the client's lazy view.
//
// A level is `rows` of cells: a digit 0 to 3 is how many sides of the cell
// are on the loop, "." says nothing. Lines run between the dots at the cells'
// corners. Solved: the lines make exactly one closed loop that never crosses
// or touches itself, and every number is right.

export const MIN_SIZE = 4;
export const MAX_SIZE = 10;

export type FenceData = { rows: string[] };
/** 0/1 rows: `h` has h + 1 rows of w sides, `v` has h rows of w + 1. */
export type FenceEdges = { h: string[]; v: string[] };

/**
 * A board's sides and dots, by index. Sides: first the flat ones, row by row
 * (the top of cell x, y is `y * w + x`), then the upright ones (its left is
 * `flat + y * (w + 1) + x`). Dots: `y * (w + 1) + x`.
 */
export type Board = {
  w: number;
  h: number;
  /** Each cell's number; -1 for none. */
  clues: number[];
  /** How many sides are flat: the first upright one's index. */
  flat: number;
  /** Each side's two dots: left and right, or top and bottom. */
  ends: [number, number][];
  /** Each cell's sides: top, right, bottom, left. */
  around: [number, number, number, number][];
  /** The two to four sides that meet at each dot. */
  at: number[][];
};

/** `rows` as a board of any size up to MAX_SIZE; null when they are not one. */
export function parseRows(rows: unknown): Board | null {
  if (!Array.isArray(rows)) return null;
  const h = rows.length;
  const w = typeof rows[0] === "string" ? rows[0].length : 0;
  if (h < 1 || h > MAX_SIZE || w < 1 || w > MAX_SIZE) return null;
  const good = (r: unknown) =>
    typeof r === "string" && r.length === w && /^[0-3.]+$/.test(r);
  if (!rows.every(good)) return null;
  const clues = [...rows.join("")].map((c) => (c === "." ? -1 : Number(c)));
  const flat = (h + 1) * w;
  const ends: Board["ends"] = [];
  for (let y = 0; y <= h; y++)
    for (let x = 0; x < w; x++) {
      const d = y * (w + 1) + x;
      ends.push([d, d + 1]);
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x <= w; x++) {
      const d = y * (w + 1) + x;
      ends.push([d, d + w + 1]);
    }
  const around = clues.map((_, i): [number, number, number, number] => {
    const x = i % w;
    const y = Math.floor(i / w);
    const left = flat + y * (w + 1) + x;
    return [i, left + 1, i + w, left];
  });
  const at: number[][] = Array.from({ length: (w + 1) * (h + 1) }, () => []);
  ends.forEach(([a, b], e) => {
    at[a]?.push(e);
    at[b]?.push(e);
  });
  return { w, h, clues, flat, ends, around, at };
}

/** Why `data` is not a level, or undefined when it is. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return "not an object";
  const board = parseRows((data as Record<string, unknown>).rows);
  if (!board || board.w < MIN_SIZE || board.h < MIN_SIZE)
    return `rows must be ${MIN_SIZE} to ${MAX_SIZE} equal rows of 0 to 3 or "."`;
  if (board.clues.every((c) => c < 1)) return "no number above 0";
  return undefined;
}

/** How many of `sides` have a line. */
export const linesOf = (on: readonly boolean[], sides: readonly number[]) =>
  sides.reduce((n, e) => n + (on[e] ? 1 : 0), 0);

/** The dots of the loop through side `from`, in order; null when there
 * is no line, or it ends or branches on the way. */
export function loopFrom(
  b: Board,
  on: readonly boolean[],
  from: number,
): number[] | null {
  if (!on[from]) return null;
  const [start, second] = b.ends[from] ?? [0, 0];
  const dots = [start];
  let side = from;
  let dot = second;
  while (dot !== start) {
    dots.push(dot);
    const lines = (b.at[dot] ?? []).filter((e) => on[e]);
    if (lines.length !== 2) return null;
    side = (lines[0] === side ? lines[1] : lines[0]) as number;
    const [p, q] = b.ends[side] ?? [0, 0];
    dot = p === dot ? q : p;
  }
  return linesOf(on, b.at[start] ?? []) === 2 ? dots : null;
}

/** Whether every line is part of a closed loop: no end, no branch. */
export const allClosed = (b: Board, on: readonly boolean[]): boolean =>
  on.includes(true) &&
  b.at.every((sides) => [0, 2].includes(linesOf(on, sides)));

/** The rules on a board and its lines. */
export function problemOf(
  b: Board,
  on: readonly boolean[],
): string | undefined {
  const from = on.indexOf(true);
  if (from < 0) return "no-loop";
  if (!allClosed(b, on)) return "open-loop";
  if (loopFrom(b, on, from)?.length !== on.filter(Boolean).length)
    return "many-loops";
  const right = b.clues.every(
    (c, i) => c < 0 || linesOf(on, b.around[i] ?? []) === c,
  );
  return right ? undefined : "numbers";
}

/** Lines as text rows, the way `parseEdges` reads them. */
export function edgesOf(b: Board, on: readonly boolean[]): FenceEdges {
  const cut = (from: number, count: number, n: number) =>
    Array.from({ length: count }, (_, y) =>
      Array.from({ length: n }, (_, x) =>
        on[from + y * n + x] ? "1" : "0",
      ).join(""),
    );
  return { h: cut(0, b.h + 1, b.w), v: cut(b.flat, b.h, b.w + 1) };
}

/** The lines of a submission; null when it does not fit the board. */
export function parseEdges(b: Board, edges: unknown): boolean[] | null {
  if (typeof edges !== "object" || edges === null) return null;
  const { h, v } = edges as Record<string, unknown>;
  const fits = (rows: unknown, count: number, n: number): rows is string[] =>
    Array.isArray(rows) &&
    rows.length === count &&
    rows.every(
      (r) => typeof r === "string" && r.length === n && /^[01]+$/.test(r),
    );
  if (!fits(h, b.h + 1, b.w) || !fits(v, b.h, b.w + 1)) return null;
  return [...h.join(""), ...v.join("")].map((c) => c === "1");
}

export function check(data: FenceData, edges: unknown): VerifyResult {
  const board = parseRows(data.rows);
  const on = board && parseEdges(board, edges);
  if (!board || !on) return { ok: false, reason: "invalid-submission" };
  const reason = problemOf(board, on);
  return reason ? { ok: false, reason } : { ok: true };
}
