import type { VerifyResult } from "./common.ts";

// The rules of the mines type (Minesweeper) without zod: the level guard and
// the check, for `mines.ts` (after its schema parse), the steps in
// `mines-solve.ts` and the client's view, whose lazy chunk must not carry zod.
//
// Open every cell without a mine. An open cell counts the mines in the (up to
// 8) cells around it; one that counts none opens them all. The level starts
// with such a cell open, so that no first step is a guess.

export const MIN_SIZE = 5;
export const MAX_SIZE = 9;
export const MIN_MINES = 3;
export const MAX_MINES = 16;
export const MINE = "*";

/** A level's `data` once it has passed `mines.ts`'s schema. */
export type MinesData = {
  /** "*" is a mine, "." is none. */
  rows: string[];
  /** The cell open at the start, row by row; no mine on it or around it. */
  start: number;
};

/** The cells around cell `i` (row-major) on a board `w` wide. */
export function around(w: number, h: number, i: number): number[] {
  const x = i % w;
  const y = Math.floor(i / w);
  const out: number[] = [];
  for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++)
    for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++)
      if (nx !== x || ny !== y) out.push(ny * w + nx);
  return out;
}

export const widthOf = (d: MinesData): number => d.rows[0]?.length ?? 0;

/** Whether each cell (row-major) holds a mine. */
export const minesOf = (d: MinesData): boolean[] =>
  [...d.rows.join("")].map((c) => c === MINE);

/** The cells with a mine, in reading order. */
export const mineCells = (d: MinesData): number[] =>
  minesOf(d).flatMap((mine, i) => (mine ? [i] : []));

/** How many mines each cell has around it (row-major). */
export function countsOf(d: MinesData): number[] {
  const mines = minesOf(d);
  const w = widthOf(d);
  return mines.map(
    (_, i) => around(w, d.rows.length, i).filter((j) => mines[j]).length,
  );
}

/** The cells that opening `i` opens, nearest first: only itself, or its whole
 * empty area with the numbers around it. `shut` cells stay closed. */
export function areaOf(
  d: MinesData,
  i: number,
  shut: (cell: number) => boolean = () => false,
): number[] {
  const counts = countsOf(d);
  const seen = new Set([i]);
  for (const c of seen)
    if (counts[c] === 0)
      for (const j of around(widthOf(d), d.rows.length, c))
        if (!shut(j)) seen.add(j);
  return [...seen];
}

/** Why `data` is not a playable level, or null when it is. Whether it goes
 * without a guess takes a search, which is not run at verify. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows, start } = data as Record<string, unknown>;
  if (
    !Array.isArray(rows) ||
    !rows.every((r) => typeof r === "string" && /^[.*]+$/.test(r))
  )
    return "rows";
  const w = rows[0]?.length ?? 0;
  const fits = (n: number) => n >= MIN_SIZE && n <= MAX_SIZE;
  if (!fits(rows.length) || !fits(w) || rows.some((r) => r.length !== w))
    return "size";
  if (!Number.isInteger(start)) return "start";
  const d = data as MinesData;
  if (d.start < 0 || d.start >= w * rows.length) return "start";
  const mines = mineCells(d);
  if (mines.length < MIN_MINES || mines.length > MAX_MINES) return "mines";
  if (minesOf(d)[d.start] || countsOf(d)[d.start] !== 0) return "start-mine";
  if (areaOf(d, d.start).length === w * rows.length - mines.length)
    return "open-already";
  return null;
}

/** Checks the cells still closed at the end against a playable level. */
export function check(d: MinesData, closed: unknown): VerifyResult {
  if (!Array.isArray(closed)) return { ok: false, reason: "bad-list" };
  const mines = mineCells(d);
  const left = new Set(closed);
  return left.size === closed.length &&
    left.size === mines.length &&
    mines.every((i) => left.has(i))
    ? { ok: true }
    : { ok: false, reason: "mines" };
}
