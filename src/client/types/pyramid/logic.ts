import {
  type Block,
  blocksOf,
  check,
  fits,
  PLACES,
  type PyramidData,
  type Row,
  totalOf,
} from "../../../core/types/pyramid-sim.ts";
import { complete } from "../../../core/types/pyramid-solve.ts";

// The pure part of the pyramid board: which block lies in which row, which row
// a tapped block goes to, what is drawn where, and the hint. A board is solved
// when the core's `check` says so, so the view and verify agree. No DOM, no
// i18n.

export {
  type Block,
  blocksOf,
  fits,
  PLACES,
  type PyramidData,
  type Row,
  totalOf,
};
export type Point = { x: number; y: number };
export type Spot = { row: number; place: number };
export type Play = {
  /** One row per target. */
  rows: readonly Row[];
  /** The blocks that lie in rows, the latest last. */
  order: readonly number[];
  /** The row that a tapped block goes to. */
  active: number;
};

export const startOf = (d: PyramidData): Play => ({
  rows: d.targets.map(() => Array<null>(PLACES).fill(null)),
  order: [],
  active: 0,
});

/** Where block `k` lies; null = in the pyramid. */
export function spotOf(play: Play, k: number): Spot | null {
  for (const [row, places] of play.rows.entries()) {
    const place = places.indexOf(k);
    if (place >= 0) return { row, place };
  }
  return null;
}

export const isFull = (row: Row | undefined) =>
  row?.every((i) => i !== null) === true;

/** Whether row `r` is full and gives its target. */
export const isRight = (d: PyramidData, play: Play, r: number) =>
  isFull(play.rows[r]) &&
  totalOf(blocksOf(d), play.rows[r] ?? []) === d.targets[r];

/** Block `k` moved to `spot` (null: back to the pyramid); a block that lay
 * there takes its place, or goes back. The same play when it can't lie there. */
export function put(
  d: PyramidData,
  play: Play,
  k: number,
  spot: Spot | null,
): Play {
  const blocks = blocksOf(d);
  const from = spotOf(play, k);
  if (!spot && !from) return play;
  if (spot && !fits(blocks[k], spot.place)) return play;
  const there = spot ? (play.rows[spot.row]?.[spot.place] ?? null) : null;
  if (there === k) return play;
  const rows = play.rows.map((row) => [...row]);
  const set = (at: Spot | null, i: number | null) => {
    const row = at && rows[at.row];
    if (row) row[at.place] = i;
  };
  const swaps =
    from !== null && there !== null && fits(blocks[there], from.place);
  set(from, swaps ? there : null);
  set(spot, k);
  const order = play.order.filter(
    (i) => i !== k && (i !== there || swaps || there === null),
  );
  const next: Play = {
    rows,
    order: spot ? [...order, k] : order,
    active: (spot ?? from)?.row ?? play.active,
  };
  return { ...next, active: nextRow(d, next) };
}

/** The row in use, or once it is right the next one that is not. */
function nextRow(d: PyramidData, play: Play): number {
  const n = d.targets.length;
  for (let i = 0; i < n; i++) {
    const r = (play.active + i) % n;
    if (!isRight(d, play, r)) return r;
  }
  return play.active;
}

/** Block `k` put on the first free place of the chosen row that it fits, or
 * why it can't go there: the row is full, or it still lacks its `+` block. */
export function take(
  d: PyramidData,
  play: Play,
  k: number,
): Play | "full" | "first" {
  const row = play.rows[play.active] ?? [];
  if (isFull(row)) return "full";
  const block = blocksOf(d)[k];
  const place = row.findIndex((i, p) => i === null && fits(block, p));
  return place < 0 ? "first" : put(d, play, k, { row: play.active, place });
}

export const submissionOf = (d: PyramidData, play: Play) =>
  check(d, play.rows).ok ? { rows: play.rows } : null;

/** A review's board, only when verify accepts it; else the start. */
export function reviewPlay(d: PyramidData, submission: unknown): Play {
  const rows = (submission as { rows?: unknown } | null)?.rows;
  const clean =
    Array.isArray(rows) &&
    rows.every((row) => Array.isArray(row) && row.every(Number.isInteger));
  if (!clean || !check(d, rows).ok) return startOf(d);
  return { rows, order: rows.flat(), active: 0 };
}

/** `place` put block `k` in a row; `back` took it out of one, because the
 * targets can't all be made around it. */
export type Hint = { kind: "place" | "back"; k: number; play: Play };

/** The next step from any board, or null when the level has no answer. */
export function nextHint(d: PyramidData, play: Play): Hint | null {
  const full = complete(d, play.rows);
  if (full) {
    const n = full.length;
    for (let i = 0; i < n; i++) {
      const row = (play.active + i) % n;
      const place = play.rows[row]?.indexOf(null) ?? -1;
      const k = full[row]?.[place];
      if (k === undefined) continue;
      return { kind: "place", k, play: put(d, play, k, { row, place }) };
    }
    return null;
  }
  const without = (k: number) => put(d, play, k, null);
  let wrong = [...play.order]
    .reverse()
    .find((k) => complete(d, without(k).rows));
  if (wrong === undefined) {
    // Several are in the way: the first one that the earlier ones can't take
    let rows = startOf(d).rows;
    for (const k of play.order) {
      const spot = spotOf(play, k);
      rows = rows.map((row, r) =>
        row.map((i, p) => (spot?.row === r && spot.place === p ? k : i)),
      );
      if (complete(d, rows)) continue;
      wrong = k;
      break;
    }
  }
  if (wrong === undefined) return null;
  return { kind: "back", k: wrong, play: without(wrong) };
}

// ---- The picture, in units of a little more than a block ----

/** The board's width. */
export const W = 6.5;
/** A block, and the steps between two. */
export const BLOCK_W = 0.92;
export const BLOCK_H = 0.74;
export const STEP_X = 1.07;
const STEP_Y = 0.85;
/** From the pyramid to the first row, with the two words above the rows. */
const GAP = 0.68;
const ROW_H = 1.26;
/** The room between the places of a row and the frame around them: beside
 * them, and over and under them, where the line of a product goes. */
export const FRAME_X = 0.13;
export const FRAME_Y = 0.27;
/** The middles of a row's target, first place, `=` and value. */
export const TARGET_X = 0.6;
const PLACE_X = 1.95;
export const EQUALS_X = PLACE_X + 2 * STEP_X + 0.95;
export const VALUE_X = EQUALS_X + 0.7;

const tiersOf = (blocks: number) => (blocks > 6 ? 4 : 3);

/** The tier of block `k` from the top, and its number there. */
export function tierOf(k: number): { tier: number; at: number } {
  let tier = 0;
  let at = k;
  while (at > tier) {
    tier++;
    at -= tier;
  }
  return { tier, at };
}

/** The middle of block `k`'s place in the pyramid. */
export function homeOf(k: number): Point {
  const { tier, at } = tierOf(k);
  return {
    x: W / 2 + (at - tier / 2) * STEP_X,
    y: BLOCK_H / 2 + tier * STEP_Y,
  };
}

/** The bottom of the pyramid. */
const footOf = (d: PyramidData) =>
  (tiersOf(d.blocks.length) - 1) * STEP_Y + BLOCK_H;
/** The middle line of row `r`, and of the words above the rows. */
export const rowY = (d: PyramidData, r: number) =>
  footOf(d) + GAP + (r + 0.5) * ROW_H;
export const headY = (d: PyramidData) => footOf(d) + GAP - 0.16;
export const downOf = (d: PyramidData) =>
  footOf(d) + GAP + d.targets.length * ROW_H;

/** The middle of a place in a row. */
export const placeAt = (d: PyramidData, { row, place }: Spot): Point => ({
  x: PLACE_X + place * STEP_X,
  y: rowY(d, row),
});

/** The middle of block `k`, wherever it lies. */
export function blockAt(d: PyramidData, play: Play, k: number): Point {
  const spot = spotOf(play, k);
  return spot ? placeAt(d, spot) : homeOf(k);
}

/** The block under a point, or -1. */
export const blockUnder = (d: PyramidData, play: Play, p: Point) =>
  d.blocks.findIndex((_, k) => {
    const at = blockAt(d, play, k);
    return (
      Math.abs(p.x - at.x) <= STEP_X / 2 && Math.abs(p.y - at.y) <= STEP_Y / 2
    );
  });

/** The row a point lies in, or -1. */
export function rowUnder(d: PyramidData, p: Point): number {
  const r = Math.floor((p.y - footOf(d) - GAP) / ROW_H);
  return p.x < 0 || p.x > W || r < 0 || r >= d.targets.length ? -1 : r;
}

/** Where a dragged block lands: the nearest place of the row it is over, or
 * null = the pyramid. A finger holds it from below, so the point between the
 * two counts, nearer the finger. */
export function dropAt(
  d: PyramidData,
  block: Point,
  pointer: Point,
): Spot | null {
  const row = rowUnder(d, {
    x: block.x,
    y: block.y + (pointer.y - block.y) * 0.6,
  });
  if (row < 0) return null;
  const place = Math.round((block.x - PLACE_X) / STEP_X);
  return { row, place: Math.min(Math.max(place, 0), PLACES - 1) };
}

/** In row `r`, the runs of places that `x` binds, from and to. */
export function products(d: PyramidData, row: Row): [number, number][] {
  const blocks = blocksOf(d);
  const out: [number, number][] = [];
  let before = -1;
  if (row[0] === null) return out;
  for (const [place, i] of row.entries()) {
    if (i === null) continue;
    const last = out[out.length - 1];
    if (blocks[i]?.op === "x") {
      if (last && last[1] === before) last[1] = place;
      else out.push([before, place]);
    }
    before = place;
  }
  return out;
}

/** The block the keys go to from block `k`: along its tier, or up and down. */
export function step(d: PyramidData, k: number, dir: string): number {
  if (k < 0) return 0;
  const { tier, at } = tierOf(k);
  const start = (t: number) => (t * (t + 1)) / 2;
  if (dir === "L") return start(tier) + Math.max(0, at - 1);
  if (dir === "R") return start(tier) + Math.min(tier, at + 1);
  if (dir === "U") return tier ? start(tier - 1) + Math.min(at, tier - 1) : k;
  return tier + 1 < tiersOf(d.blocks.length) ? start(tier + 1) + at : k;
}

/** A block as it is written on it, with the real minus and times signs. */
export const labelOf = ({ op, n }: Block) =>
  `${op === "-" ? "−" : op === "x" ? "×" : "+"}${n}`;
/** A value, with the real minus sign. */
export const numberOf = (n: number) => (n < 0 ? `−${-n}` : `${n}`);
