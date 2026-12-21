import type { VerifyResult } from "./common.ts";

// The lights rules without zod (Lanterns): the level guard, one tap, the
// replay and the check, for both `lights.ts` (after its schema parse) and the
// client's lights view, whose lazy chunk must not carry zod. So "the view
// shows the lanterns lit" and "verify sees them lit" are the same function,
// `tap`.
//
// A level is a grid of `w` × `h` lanterns (x→, y↓), drawn as text rows: `*`
// a lit lantern, `.` a dark one. `start` is how the lanterns hang at first,
// `target` the picture to match. A tap switches a lantern and its up to four
// neighbours (up, right, down, left) on↔off. `maxTaps`, when set, is the most
// taps a solution may use.

export const MAX_COLS = 8;
export const MAX_ROWS = 8;
export const MAX_TAPS = 2_000;

export const ON = "*";
export const OFF = ".";

/** A level's `data` once it has passed `lights.ts`'s schema. */
export type LightsData = {
  w: number;
  h: number;
  start: string[];
  target: string[];
  maxTaps?: number | undefined;
};

const ROW = /^[.*]+$/;

/** A board's lanterns, row-major: true = lit. */
export const lit = (rows: readonly string[]): boolean[] =>
  [...rows.join("")].map((c) => c === ON);

/** The cells a tap on cell `i` switches: itself, then its neighbours. */
export function reach(w: number, h: number, i: number): number[] {
  const x = i % w;
  const y = Math.floor(i / w);
  const cells = [i];
  if (y > 0) cells.push(i - w);
  if (x < w - 1) cells.push(i + 1);
  if (y < h - 1) cells.push(i + w);
  if (x > 0) cells.push(i - 1);
  return cells;
}

/** `board` after a tap on cell `i` (a new array; `board` is untouched). */
export function tap(
  board: readonly boolean[],
  w: number,
  h: number,
  i: number,
): boolean[] {
  const next = board.slice();
  for (const c of reach(w, h, i)) next[c] = !next[c];
  return next;
}

/** The board after every tap (cell indices) in turn, from `start`. */
export function replay(d: LightsData, taps: readonly number[]): boolean[] {
  let board = lit(d.start);
  for (const i of taps) board = tap(board, d.w, d.h, i);
  return board;
}

/** How many lanterns differ between two boards. */
export const differ = (a: readonly boolean[], b: readonly boolean[]): number =>
  a.filter((v, i) => v !== b[i]).length;

const isInt = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

const isBoard = (rows: unknown, w: number, h: number): boolean =>
  Array.isArray(rows) &&
  rows.length === h &&
  rows.every((r) => typeof r === "string" && r.length === w);

/**
 * Why `data` is not a playable level, or undefined when it is: 1–MAX_COLS ×
 * 1–MAX_ROWS lanterns; `start` and `target` each `h` rows of `w` `*`/`.`;
 * `maxTaps`, if any, 1–MAX_TAPS; `start` not already the picture. Whether
 * the picture can be reached is not checked here: `lights-solve.ts`'s
 * `unique` hook decides it for `levels:check`. Never throws.
 */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return "not-an-object";
  const { w, h, start, target, maxTaps } = data as Record<string, unknown>;
  if (!isInt(w, 1, MAX_COLS) || !isInt(h, 1, MAX_ROWS)) return "size";
  if (!isBoard(start, w, h) || !isBoard(target, w, h)) return "not-the-size";
  const rows = [...(start as string[]), ...(target as string[])];
  if (!rows.every((r) => ROW.test(r))) return "bad-character";
  if (maxTaps !== undefined && !isInt(maxTaps, 1, MAX_TAPS)) return "max-taps";
  if ((start as string[]).join("") === (target as string[]).join("")) {
    return "already-solved";
  }
  return undefined;
}

/** The level's data, or null (see `levelProblem`). */
export const readLevel = (data: unknown): LightsData | null =>
  levelProblem(data) === undefined ? (data as LightsData) : null;

/**
 * The taps' cell indices (row-major) when every tap is an [x, y] pair of
 * integers on the board, else null.
 */
export function cellsOf(
  d: LightsData,
  taps: readonly unknown[],
): number[] | null {
  const cells: number[] = [];
  for (const t of taps) {
    if (!Array.isArray(t) || t.length !== 2) return null;
    const [x, y] = t as unknown[];
    if (!isInt(x, 0, d.w - 1) || !isInt(y, 0, d.h - 1)) return null;
    cells.push(y * d.w + x);
  }
  return cells;
}

/**
 * `verify` after parsing: every tap an [x, y] on the board (else
 * `invalid-submission`); at most MAX_TAPS taps, and at most `maxTaps` when
 * the level sets it (`too-many-taps`); the board after the taps equals the
 * picture (`not-target`). Never throws, even on taps that are not a list.
 */
export function check(d: LightsData, taps: unknown): VerifyResult {
  const cells = Array.isArray(taps) ? cellsOf(d, taps) : null;
  if (!cells) return { ok: false, reason: "invalid-submission" };
  if (cells.length > (d.maxTaps ?? MAX_TAPS) || cells.length > MAX_TAPS) {
    return { ok: false, reason: "too-many-taps" };
  }
  return differ(replay(d, cells), lit(d.target)) === 0
    ? { ok: true }
    : { ok: false, reason: "not-target" };
}
