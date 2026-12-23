import {
  around,
  atCorner,
  check,
  type FleetData,
  numbersOf,
  SHIP as SHIP_CHAR,
  shipsOf,
  WATER as WATER_CHAR,
} from "../../../core/types/fleet-sim.ts";
import { type Known, settled, solve } from "../../../core/types/fleet-solve.ts";
import { type Cell, paint } from "../../board/paint.ts";

// The pure part of the fleet board. The board is one mark per cell
// (row-major): empty, ship or water (the player's own note; it counts as empty
// everywhere the rules look). A number's cell holds NUMBER and never changes.
// A tap cycles its cell; a drag repeats its first cell's change along a line
// (board/paint.ts). No DOM, no i18n.

export const EMPTY = 0;
export const SHIP = 1;
export const WATER = 2;
export const NUMBER = 3;
export type Mark = typeof EMPTY | typeof SHIP | typeof WATER | typeof NUMBER;
export type Marks = readonly Mark[];

const widthOf = (d: FleetData): number => d.rows[0]?.length ?? 0;

/** The board at the start of the level. */
export const blank = (d: FleetData): Mark[] =>
  numbersOf(d).map((n) => (n < 0 ? EMPTY : NUMBER));

/** A tap's change: empty to ship, ship to water, water to empty. */
export const nextMark = (cur: Mark): Mark =>
  cur === EMPTY ? SHIP : cur === SHIP ? WATER : cur === WATER ? EMPTY : cur;

/** A right-click's (or X's) change: water, or empty again from water. */
export const waterMark = (cur: Mark): Mark =>
  cur === NUMBER ? cur : cur === WATER ? EMPTY : WATER;

/** One cell changed by `change`; the same board when nothing changes. */
export function act(
  base: Marks,
  w: number,
  c: Cell,
  change: (cur: Mark) => Mark = nextMark,
): Marks {
  const cur = base[c.y * w + c.x] ?? NUMBER;
  const to = change(cur);
  return to === cur ? base : paint(base, w, [c], cur, to);
}

const shipCells = (marks: Marks): boolean[] => marks.map((m) => m === SHIP);

/**
 * wrong: it has too many ship cells around it, or can no longer get enough.
 * done: it has them all, or nothing around it is left to decide. A 0 has them
 * all from the start, so it stays open until its cells are decided.
 */
export type NumberState = "open" | "done" | "wrong";

/** How each cell's number stands (row-major); null without a number. */
export function numberStates(
  d: FleetData,
  marks: Marks,
): (NumberState | null)[] {
  return numbersOf(d).map((n, i) => {
    if (n < 0) return null;
    const near = around(widthOf(d), d.rows.length, i).map((j) => marks[j]);
    const got = near.filter((m) => m === SHIP).length;
    const left = near.filter((m) => m === EMPTY).length;
    if (got > n || got + left < n) return "wrong";
    return got === n && (n > 0 || left === 0) ? "done" : "open";
  });
}

/** The ship cells that break a rule: two that touch at a corner, or a ship
 * longer than any in the list. */
export function clashes(d: FleetData, marks: Marks): Set<number> {
  const w = widthOf(d);
  const on = shipCells(marks);
  const out = new Set<number>();
  on.forEach((ship, i) => {
    if (!ship) return;
    for (const j of around(w, d.rows.length, i))
      if (on[j] && atCorner(w, i, j)) out.add(i);
  });
  for (const ship of shipsOf(w, on))
    if (ship.length > (d.ships[0] ?? 0)) for (const i of ship) out.add(i);
  return out;
}

/** For each ship of the list, whether the board has one of its length. */
export function foundShips(d: FleetData, marks: Marks): boolean[] {
  const have = shipsOf(widthOf(d), shipCells(marks)).map((s) => s.length);
  return d.ships.map((n) => {
    const k = have.indexOf(n);
    if (k >= 0) have.splice(k, 1);
    return k >= 0;
  });
}

/** The board as handed in: only the ships. */
export function rowsOf(d: FleetData, marks: Marks): string[] {
  const w = widthOf(d);
  const cells = marks.map((m) => (m === SHIP ? SHIP_CHAR : WATER_CHAR));
  return d.rows.map((_, y) => cells.slice(y * w, (y + 1) * w).join(""));
}

export const solvedBy = (d: FleetData, marks: Marks): boolean =>
  check(d, rowsOf(d, marks)).ok;

const withShips = (d: FleetData, rows: readonly string[]): Mark[] => {
  const cells = rows.join("");
  return blank(d).map((m, i) => (cells[i] === SHIP_CHAR ? SHIP : m));
};

/** A submission's board, only when the core rules accept it; else the start. */
export function reviewMarks(d: FleetData, submission: unknown): Mark[] {
  const rows = (submission as { rows?: unknown } | null)?.rows;
  return check(d, rows).ok ? withShips(d, rows as string[]) : blank(d);
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<FleetData, Mark[] | null>();

function goalOf(d: FleetData): Mark[] | null {
  if (!solutions.has(d)) {
    const rows = solve(d);
    solutions.set(d, rows ? withShips(d, rows) : null);
  }
  return solutions.get(d) ?? null;
}

/** A cell (row-major) and what the hint makes of it. */
export type Hint = { i: number; to: typeof EMPTY | typeof SHIP };

/**
 * One hint: clears a wrong mark; when there is none, sets the ship cell that
 * is found first from the player's own marks by the plain steps
 * (fleet-solve.ts), else the first one missing. Null when solved or
 * unsolvable.
 */
export function nextHint(d: FleetData, marks: Marks): Hint | null {
  const goal = goalOf(d);
  if (!goal || solvedBy(d, marks)) return null;
  const wrong = marks.findIndex((m, i) =>
    m === SHIP ? goal[i] !== SHIP : m === WATER && goal[i] === SHIP,
  );
  if (wrong >= 0) return { i: wrong, to: EMPTY };
  let known: Known = marks.map((m) => (m === EMPTY ? null : m === SHIP));
  for (;;) {
    const next = settled(d, known, true);
    const ship = next.find((s) => s.ship);
    if (ship) return { i: ship.i, to: SHIP };
    if (next.length === 0) break;
    known = known.map((k, i) => (next.some((s) => s.i === i) ? false : k));
  }
  const i = goal.findIndex((m, j) => m === SHIP && marks[j] !== SHIP);
  return i < 0 ? null : { i, to: SHIP };
}

export const applyHint = (marks: Marks, h: Hint): Mark[] =>
  marks.map((m, i) => (i === h.i ? h.to : m));
