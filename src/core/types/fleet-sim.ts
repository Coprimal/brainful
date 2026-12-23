import type { VerifyResult } from "./common.ts";

// The rules of the fleet type (Fleet) without zod: the level guard and the
// check, for `fleet.ts` (after its schema parse), the search in
// `fleet-solve.ts` and the client's view, whose lazy chunk must not carry zod.
//
// Ships are straight, 1 to 4 cells long, and never touch, not even at a
// corner. A number stands on water and counts the ship cells among the (up
// to 8) cells around it. The list `ships` names every ship.

export const MIN_SIZE = 4;
export const MAX_SIZE = 6;
export const MAX_LENGTH = 4;
export const MAX_SHIPS = 6;
export const SHIP = "#";
export const WATER = ".";

/** A level's `data` once it has passed `fleet.ts`'s schema. */
export type FleetData = {
  /** A digit is a number, "." a cell the player decides. */
  rows: string[];
  /** The length of every ship, longest first. */
  ships: number[];
};

const isRows = (v: unknown, cell: RegExp): v is string[] =>
  Array.isArray(v) && v.every((r) => typeof r === "string" && cell.test(r));

/** Why `data` is not a playable level, or null when it is. Whether it has one
 * answer takes a search, which is not run at verify. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows, ships } = data as Record<string, unknown>;
  if (!isRows(rows, /^[.0-8]+$/)) return "rows";
  const w = rows[0]?.length ?? 0;
  const fits = (n: number) => n >= MIN_SIZE && n <= MAX_SIZE;
  if (!fits(rows.length) || !fits(w) || rows.some((r) => r.length !== w))
    return "size";
  if (
    !Array.isArray(ships) ||
    ships.length < 1 ||
    ships.length > MAX_SHIPS ||
    !ships.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_LENGTH)
  )
    return "ships";
  if (ships.some((n, i) => i > 0 && n > ships[i - 1])) return "ships-order";
  return null;
}

/** The number on each cell (row-major), or -1. */
export const numbersOf = (d: FleetData): number[] =>
  [...d.rows.join("")].map((c) => (c === WATER ? -1 : Number(c)));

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

/** Whether two cells beside each other share only a corner. */
export const atCorner = (w: number, i: number, j: number): boolean =>
  i % w !== j % w && Math.floor(i / w) !== Math.floor(j / w);

/** The ships of a board whose ship cells are `on`: groups of cells that share
 * a side, each in reading order. */
export function shipsOf(w: number, on: readonly boolean[]): number[][] {
  const h = Math.ceil(on.length / w);
  const seen = new Set<number>();
  const out: number[][] = [];
  on.forEach((ship, start) => {
    if (!ship || seen.has(start)) return;
    const group = [start];
    seen.add(start);
    for (const i of group)
      for (const j of around(w, h, i))
        if (on[j] && !seen.has(j) && !atCorner(w, i, j)) {
          seen.add(j);
          group.push(j);
        }
    out.push(group.sort((a, b) => a - b));
  });
  return out;
}

/** Checks a board against a playable level. */
export function check(d: FleetData, board: unknown): VerifyResult {
  const h = d.rows.length;
  const w = d.rows[0]?.length ?? 0;
  if (
    !isRows(board, /^[.#]+$/) ||
    board.length !== h ||
    board.some((r) => r.length !== w)
  )
    return { ok: false, reason: "bad-board" };
  const on = [...board.join("")].map((c) => c === SHIP);
  const numbers = numbersOf(d);
  if (numbers.some((n, i) => n >= 0 && on[i]))
    return { ok: false, reason: "on-number" };
  // No two at a corner leaves straight ships only: a bend has such a pair.
  const touch = on.some(
    (ship, i) =>
      ship && around(w, h, i).some((j) => on[j] && atCorner(w, i, j)),
  );
  if (touch) return { ok: false, reason: "touch" };
  const lengths = shipsOf(w, on)
    .map((s) => s.length)
    .sort((a, b) => b - a);
  if (lengths.join() !== d.ships.join()) return { ok: false, reason: "ships" };
  const wrong = numbers.some(
    (n, i) => n >= 0 && around(w, h, i).filter((j) => on[j]).length !== n,
  );
  return wrong ? { ok: false, reason: "number" } : { ok: true };
}
