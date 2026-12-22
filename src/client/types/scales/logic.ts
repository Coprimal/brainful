import {
  check,
  type Pan,
  type ScalesData,
  type Spot,
  sumsOf,
} from "../../../core/types/scales-sim.ts";
import {
  BUDGET,
  complete,
  leftOver,
} from "../../../core/types/scales-solve.ts";

// The pure part of the scales board: which weight lies where, what is drawn
// where (the pans go down and up with what lies on them), and the hint. A
// board is solved when the core's `check` says so, so the view and verify
// agree. No DOM, no i18n.

export type { Pan, ScalesData, Spot };
export type Point = { x: number; y: number };
export type Play = {
  /** Where each loose weight lies; null = in the tray. */
  place: readonly (Spot | null)[];
  /** The placed weights, the latest last. */
  order: readonly number[];
};

export const startOf = (d: ScalesData): Play => ({
  place: d.pool.map(() => null),
  order: [],
});

/** Weight `k` moved to `spot` (null: back to the tray). */
export function put(play: Play, k: number, spot: Spot | null): Play {
  const place = play.place.map((p, i) => (i === k ? spot : p));
  const order = play.order.filter((i) => i !== k);
  return { place, order: spot ? [...order, k] : order };
}

export const sameSpot = (a: Spot | null | undefined, b: Spot | null) =>
  a?.scale === b?.scale && a?.pan === b?.pan;

/** The submission once every weight lies on a pan and all is level. */
export const submissionOf = (d: ScalesData, play: Play) =>
  check(d, play.place).ok ? { place: play.place as readonly Spot[] } : null;

/** A review's board, only when verify accepts it; else the start. */
export function reviewPlay(d: ScalesData, submission: unknown): Play {
  const place = (submission as { place?: unknown } | null)?.place;
  if (!Array.isArray(place) || !check(d, place).ok) return startOf(d);
  // The heaviest first, for admin's step by step solution.
  return { place, order: leftOver(d, []) };
}

/** `place` put weight `k` down; `back` took it off because the rest can't be
 * placed around it; `other` took it off only to try another way. */
export type Hint = { kind: "place" | "back" | "other"; k: number; play: Play };

/**
 * The next step from any board. All searches of one press share a budget; when
 * it runs out nobody knows whether the board can still be solved, so the known
 * solution leads instead. `known` is that solution (core `complete`).
 */
export function nextHint(
  d: ScalesData,
  play: Play,
  known: () => readonly Spot[] | null,
  budget = BUDGET,
): Hint | null {
  const steps = { left: budget };
  const add = (spotOf: (k: number) => Spot | null | undefined): Hint | null => {
    const k = leftOver(d, play.place)[0];
    const spot = k === undefined ? null : spotOf(k);
    if (k === undefined || !spot) return null;
    return { kind: "place", k, play: put(play, k, spot) };
  };
  const off = (kind: "back" | "other", k: number): Hint => ({
    kind,
    k,
    play: put(play, k, null),
  });

  const now = complete(d, play.place, steps);
  if (Array.isArray(now)) return add((k) => now[k]);
  const latest = [...play.order].reverse();
  const last = latest[0];
  if (last === undefined && now === "none") return null;
  if (now === "none") {
    for (const k of latest) {
      const rest = complete(d, put(play, k, null).place, steps);
      if (Array.isArray(rest)) return off("back", k);
      if (rest === "unknown") break;
    }
    // Several are in the way: nothing says that it is this one.
    return off("other", last as number);
  }

  const full = known();
  if (!full) return last === undefined ? null : off("other", last);
  // Equal weights may stand in for each other: each placed one takes a spot of
  // the solution where one like it lies.
  const free = new Set(full.keys());
  const like = (k: number, spot?: Spot | null) =>
    [...free].find(
      (j) =>
        d.pool[j] === d.pool[k] &&
        (spot === undefined || sameSpot(full[j], spot)),
    );
  const wrong: number[] = [];
  for (const k of latest) {
    const j = like(k, play.place[k]);
    if (j === undefined) wrong.push(k);
    else free.delete(j);
  }
  if (wrong[0] !== undefined) return off("other", wrong[0]);
  return add((k) => full[like(k) ?? -1]);
}

// ---- The picture, in units of a little more than a weight ----

/** The board's width, and the height of one scale. */
export const W = 7.6;
export const SCALE_H = 2.85;
const TRAY_GAP = 0.2;
const TRAY_H = 1.15;
/** A weight's box, and the room between two. */
const BOX = 0.9;
const ROOM = 0.04;
/** From the middle to a pan's middle, and half a pan. */
const ARM = 1.95;
export const HALF = 1.66;
/** A level pan's top, and the beam's middle, from the scale's top. */
const PAN_Y = 1.68;
export const BEAM_Y = 2.02;
/** The steepest lean, in degrees, and the difference that gives it. */
const LEAN = 8;
const FULL = 8;

export type Look = { x: number; y: number; size: number };
export type Picture = {
  scales: {
    /** Degrees; the right pan goes down when it is positive. */
    lean: number;
    level: boolean;
    /** The middle of the pan's top. */
    L: Point;
    R: Point;
    sums: [number, number];
  }[];
  fixed: { n: number; at: Look }[];
  /** The loose weights, in the level's order. */
  pool: Look[];
};

export const downOf = (d: ScalesData) =>
  d.scales.length * SCALE_H + TRAY_GAP + TRAY_H;
export const trayOf = (d: ScalesData) => ({
  y: d.scales.length * SCALE_H + TRAY_GAP,
  h: TRAY_H,
});

/** The middle of weight `k`'s own slot in the tray. */
export function slotOf(d: ScalesData, k: number): Look {
  const step = Math.min(1.15, W / d.pool.length);
  return {
    x: W / 2 + (k + 0.5 - d.pool.length / 2) * step,
    y: trayOf(d).y + TRAY_H / 2,
    size: BOX,
  };
}

/** Weight `i` of `n` on a pan, from the middle of its top: one row, or two of
 * smaller ones from the bottom, so that a scale never needs more height. */
function onPan(i: number, n: number): Look {
  const across = n <= 3 ? 3 : n <= 10 ? 5 : 6;
  const size = n <= 3 ? BOX : n <= 10 ? 0.62 : 0.5;
  const step = size + ROOM;
  const row = Math.floor(i / across);
  const inRow = Math.min(across, n - row * across);
  return {
    x: ((i % across) + 0.5 - inRow / 2) * step,
    y: -(row + 0.5) * step,
    size,
  };
}

export function pictureOf(d: ScalesData, play: Play): Picture {
  const sums = sumsOf(d, play.place);
  const pool = d.pool.map((_, k) => slotOf(d, k));
  const fixed: Picture["fixed"] = [];
  const scales = d.scales.map((s, i) => {
    const [l, r] = sums[i] ?? [0, 0];
    const share = Math.min(1, Math.abs(r - l) / FULL);
    // Even the smallest difference shows.
    const lean = Math.sign(r - l) * (r === l ? 0 : 0.4 + 0.6 * share) * LEAN;
    const drop = ARM * Math.sin((lean * Math.PI) / 180);
    const top = i * SCALE_H;
    const L = { x: W / 2 - ARM, y: top + PAN_Y - drop };
    const R = { x: W / 2 + ARM, y: top + PAN_Y + drop };
    for (const pan of ["L", "R"] as const) {
      const at = pan === "L" ? L : R;
      const own = pan === "L" ? s.left : s.right;
      const on = play.order.filter((k) =>
        sameSpot(play.place[k], { scale: i, pan }),
      );
      const look = (j: number): Look => {
        const p = onPan(j, own.length + on.length);
        return { x: at.x + p.x, y: at.y + p.y, size: p.size };
      };
      for (const [j, n] of own.entries()) fixed.push({ n, at: look(j) });
      for (const [j, k] of on.entries()) pool[k] = look(own.length + j);
    }
    return { lean, level: l === r, L, R, sums: [l, r] as [number, number] };
  });
  return { scales, fixed, pool };
}

/** The pan a point lies over, or null (over the tray or off the board). */
export function spotAt(d: ScalesData, p: Point): Spot | null {
  const scale = Math.floor(p.y / SCALE_H);
  if (p.x < 0 || p.x > W || scale < 0 || scale >= d.scales.length) return null;
  return { scale, pan: p.x < W / 2 ? "L" : "R" };
}

/** Where a dragged weight lands. A finger holds it from below, so the place
 * counts between the two, nearer the finger: a weight led over the tray goes
 * there, and one led sideways stays on its scale. */
export const dropAt = (d: ScalesData, weight: Point, pointer: Point) =>
  spotAt(d, { x: weight.x, y: weight.y + (pointer.y - weight.y) * 0.7 });
