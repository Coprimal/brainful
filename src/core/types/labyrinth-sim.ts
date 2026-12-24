import type { VerifyResult } from "./common.ts";

// The rules of the classic maze (Classic Maze) without zod, for
// `labyrinth.ts` (after its schema parse), the solver and the client's view,
// whose lazy chunk must not carry zod: the level guard, where a step leads
// and the check of a finished line.
//
// A maze as printed on paper: thin walls between square cells, a gap in the
// frame to go in and one to come out. One digit per cell: 0 no wall, 1 a wall
// on its right, 2 a wall below it, 3 both, so each inner wall is written once;
// the frame is always there. There is exactly one way between any two cells
// (no loops, no closed rooms), so a wrong way is always a dead end.

export const MIN_SIDE = 4;
export const MAX_SIDE = 16;
/** One less than the cells of the largest maze. */
export const MAX_MOVES = MAX_SIDE * MAX_SIDE - 1;

export type Dir = "U" | "D" | "L" | "R";
export const DIRS: readonly Dir[] = ["U", "R", "D", "L"];

/** A level's `data` once it has passed `labyrinth.ts`'s schema. */
export type LabyrinthData = {
  rows: string[];
  /** The gaps in the frame: the side (T, R, B, L) and the column or row. */
  in: string;
  out: string;
};

/** A gap in the frame: its side and the cell behind it. */
export type Gap = { side: "T" | "R" | "B" | "L"; cell: number };

/** Cell i is (i % w, floor(i / w)). */
export type Board = {
  w: number;
  h: number;
  /** Per cell: a wall on its right, a wall below it; the frame not included. */
  right: boolean[];
  below: boolean[];
  in: Gap;
  out: Gap;
};

function gapOf(text: string, w: number, h: number): Gap | null {
  const m = /^([TRBL])(0|[1-9]\d?)$/.exec(text);
  if (!m) return null;
  const side = m[1] as Gap["side"];
  const n = Number(m[2]);
  if (n >= (side === "T" || side === "B" ? w : h)) return null;
  const cell = {
    T: n,
    B: (h - 1) * w + n,
    L: n * w,
    R: n * w + w - 1,
  }[side];
  return { side, cell };
}

/** The cell one step `dir` from `i`, or -1 through a wall or off the board. */
export function stepTo(b: Board, i: number, dir: Dir): number {
  const x = i % b.w;
  if (dir === "R") return x === b.w - 1 || b.right[i] ? -1 : i + 1;
  if (dir === "L") return x === 0 || b.right[i - 1] ? -1 : i - 1;
  if (dir === "D")
    return i + b.w >= b.right.length || b.below[i] ? -1 : i + b.w;
  return i < b.w || b.below[i - b.w] ? -1 : i - b.w;
}

/** The cells one step from `i`. */
export const nearOf = (b: Board, i: number): number[] =>
  DIRS.map((dir) => stepTo(b, i, dir)).filter((to) => to >= 0);

function parse({ rows, in: a, out: z }: LabyrinthData): Board | null {
  const h = rows.length;
  const w = (rows[0] ?? "").length;
  const cells = [...rows.join("")].map(Number);
  const from = gapOf(a, w, h);
  const to = gapOf(z, w, h);
  return from && to
    ? {
        w,
        h,
        right: cells.map((n) => (n & 1) !== 0),
        below: cells.map((n) => (n & 2) !== 0),
        in: from,
        out: to,
      }
    : null;
}

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const d = data as Record<string, unknown>;
  const { rows } = d;
  if (typeof d.in !== "string" || typeof d.out !== "string") return "gaps";
  if (!Array.isArray(rows) || rows.length < MIN_SIDE || rows.length > MAX_SIDE)
    return "size";
  if (!rows.every((r) => typeof r === "string")) return "not-text";
  const w = (rows[0] as string).length;
  if (w < MIN_SIDE || w > MAX_SIDE) return "size";
  if (!rows.every((r) => (r as string).length === w)) return "not-rectangular";
  if (!rows.every((r) => /^[0-3]+$/.test(r as string))) return "bad-character";
  // The frame is always there, so a wall on it would be written twice.
  if (rows.some((r) => /[13]$/.test(r as string))) return "wall-on-the-frame";
  if (/[23]/.test(rows[rows.length - 1] as string)) return "wall-on-the-frame";
  const b = parse(data as LabyrinthData);
  if (!b) return "gaps";
  if (b.in.cell === b.out.cell) return "same-cell";
  // One passage fewer than cells and every cell reached: exactly one way.
  const seen = new Set([b.in.cell]);
  let passages = 0;
  for (const i of seen)
    for (const to of nearOf(b, i)) {
      passages++;
      seen.add(to);
    }
  if (seen.size !== b.right.length) return "closed-room";
  return passages / 2 === b.right.length - 1 ? null : "loop";
}

/** The board of a valid level (see `levelProblem`), else null. */
export const boardOf = (data: unknown): Board | null =>
  levelProblem(data) ? null : parse(data as LabyrinthData);

/** Whether `moves` lead from the entrance to the exit. The first fault wins. */
export function check(b: Board, moves: string): VerifyResult {
  const seen = new Set([b.in.cell]);
  let at = b.in.cell;
  for (const dir of moves) {
    at = stepTo(b, at, dir as Dir);
    if (at < 0) return { ok: false, reason: "wall" };
    if (seen.has(at)) return { ok: false, reason: "cell-twice" };
    seen.add(at);
  }
  return at === b.out.cell
    ? { ok: true }
    : { ok: false, reason: "not-at-the-exit" };
}
