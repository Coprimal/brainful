import {
  around,
  atCorner,
  check,
  type FleetData,
  levelProblem,
  numbersOf,
  SHIP,
  WATER,
} from "./fleet-sim.ts";

// The search of a fleet level (the ships from longest to shortest, cut at the
// first number passed or out of reach), and the plain steps of a player, to
// tell how hard a level is and to give hints.

const BUDGET = 200_000;

/** The cells of every way to lay a ship of `length` off the numbers. */
function layings(d: FleetData, length: number): number[][] {
  const h = d.rows.length;
  const w = d.rows[0]?.length ?? 0;
  const numbers = numbersOf(d);
  const out: number[][] = [];
  for (const [dx, dy] of length === 1
    ? [[1, 0]]
    : [
        [1, 0],
        [0, 1],
      ])
    for (let y = 0; y + dy * (length - 1) < h; y++)
      for (let x = 0; x + dx * (length - 1) < w; x++) {
        const cells = Array.from(
          { length },
          (_, k) => (y + dy * k) * w + x + dx * k,
        );
        if (cells.every((i) => numbers[i] === -1)) out.push(cells);
      }
  return out;
}

type Search = {
  found: string[][];
  spent: boolean;
  /** Layings tried. */
  steps: number;
};

export function search(d: FleetData, limit: number): Search {
  const h = d.rows.length;
  const w = d.rows[0]?.length ?? 0;
  const numbers = numbersOf(d);
  const near = numbers.map((_, i) => around(w, h, i));
  const ways = d.ships.map((n) => layings(d, n));
  const ship = numbers.map(() => false);
  /** Ship cells around each cell; with `ship`, what no other ship may use. */
  const got = numbers.map(() => 0);
  const open = (i: number) => numbers[i] === -1 && !ship[i] && got[i] === 0;
  const found: string[][] = [];
  let steps = 0;

  const put = (cells: readonly number[], on: boolean) => {
    for (const i of cells) {
      ship[i] = on;
      for (const j of near[i] ?? []) got[j] = (got[j] ?? 0) + (on ? 1 : -1);
    }
  };
  const reachable = () =>
    numbers.every((n, i) => {
      if (n < 0) return true;
      const have = got[i] ?? 0;
      if (have >= n) return have === n;
      return have + (near[i]?.filter(open).length ?? 0) >= n;
    });
  const go = (k: number, from: number): void => {
    if (k === d.ships.length) {
      if (!numbers.every((n, i) => n < 0 || got[i] === n)) return;
      const cells = ship.map((on) => (on ? SHIP : WATER)).join("");
      found.push(d.rows.map((_, y) => cells.slice(y * w, (y + 1) * w)));
      return;
    }
    const all = ways[k] ?? [];
    for (let p = from; p < all.length; p++) {
      if (found.length >= limit || steps > BUDGET) return;
      steps++;
      const cells = all[p] ?? [];
      if (!cells.every(open)) continue;
      put(cells, true);
      // Ships of one length go down in order, so no fleet is counted twice.
      if (reachable()) go(k + 1, d.ships[k + 1] === d.ships[k] ? p + 1 : 0);
      put(cells, false);
    }
  };
  go(0, 0);
  return { found, spent: steps > BUDGET, steps };
}

/** The board of a level, or null when there is none or the search gives up. */
export function solve(data: unknown): string[] | null {
  if (levelProblem(data)) return null;
  return search(data as FleetData, 1).found[0] ?? null;
}

export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data)) return "none";
  const { found, spent } = search(data as FleetData, 2);
  if (found.length > 1) return "multiple";
  if (spent) return "unknown";
  return found.length === 1 ? "unique" : "none";
}

/** What is known of each cell (row-major): ship, water, or not yet. */
export type Known = readonly (boolean | null)[];

/** Nothing known but that a number stands on water. */
export const startKnown = (d: FleetData): Known =>
  numbersOf(d).map((n) => (n < 0 ? null : false));

/**
 * The cells that one number settles alone: it has all its ship cells, so the
 * rest around it is water; or it needs every open cell around it. With
 * `corners` also the cells at the corners of a ship cell, which are water.
 */
export function settled(
  d: FleetData,
  known: Known,
  corners: boolean,
): { i: number; ship: boolean }[] {
  const h = d.rows.length;
  const w = d.rows[0]?.length ?? 0;
  const out = new Map<number, boolean>();
  numbersOf(d).forEach((n, i) => {
    const near = around(w, h, i);
    if (corners && known[i])
      for (const j of near)
        if (known[j] === null && atCorner(w, i, j)) out.set(j, false);
    if (n < 0) return;
    const left = near.filter((j) => known[j] === null);
    const have = near.filter((j) => known[j]).length;
    if (have === n) for (const j of left) out.set(j, false);
    else if (have + left.length === n) for (const j of left) out.set(j, true);
  });
  return [...out].map(([i, ship]) => ({ i, ship }));
}

/** Whether such steps alone find every ship. */
export function bySteps(d: FleetData, corners: boolean): boolean {
  const known = [...startKnown(d)];
  for (;;) {
    const next = settled(d, known, corners);
    if (next.length === 0) break;
    for (const { i, ship } of next) known[i] = ship;
  }
  const w = d.rows[0]?.length ?? 0;
  const cells = known.map((k) => (k ? SHIP : WATER)).join("");
  return check(
    d,
    d.rows.map((_, y) => cells.slice(y * w, (y + 1) * w)),
  ).ok;
}

/** The most cells an easy level leaves open. */
const EASY_OPEN = 12;

/** Easy: a small board that the numbers fill one at a time. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as FleetData;
  const open = startKnown(d).filter((k) => k === null).length;
  return open <= EASY_OPEN && bySteps(d, false);
}
