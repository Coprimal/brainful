import {
  type Cell,
  cellsOf,
  check,
  cover,
  type PatchData,
  type Placed,
  turned,
} from "../../../core/types/patch-sim.ts";
import { BUDGET, complete, likeness } from "../../../core/types/patch-solve.ts";

// The pure part of the shapes board: where each piece is and which way round,
// what a drop or a tap does with it, where all of it is drawn, and the hint.
// A place is legal when the core's `cover` says so, so the view and verify
// agree. No DOM, no i18n.

export type { PatchData, Placed };
/** The top left corner of a piece's box, in outline cells. */
export type At = { x: number; y: number };
/** `turns` only ever grows, so a piece always turns the same way. */
export type Item = { turns: number; at: At | null };
export type Play = {
  items: readonly Item[];
  /** The placed pieces, the latest last. */
  order: readonly number[];
};

export const startOf = (d: PatchData): Play => ({
  items: d.pieces.map(() => ({ turns: 0, at: null })),
  order: [],
});

export const pieceOf = (d: PatchData, k: number): string[] => d.pieces[k] ?? [];
/** A piece's picture as it lies after `turns`. */
export const lying = (d: PatchData, k: number, turns: number): string[] =>
  turned(pieceOf(d, k), turns % 4);
export const sizeOf = (rows: readonly string[]): [number, number] => [
  rows[0]?.length ?? 0,
  rows.length,
];

const placedOf = ({ turns, at }: Item): Placed | null =>
  at && { rot: turns % 4, ...at };
export const placesOf = (play: Play) => play.items.map(placedOf);

/** Which piece lies on each outline cell ("x,y"). */
export function coverOf(d: PatchData, play: Play): Map<string, number> {
  const r = cover(d, placesOf(play));
  return "on" in r ? r.on : new Map();
}

/** Piece `k` moved to `at` (null: back to the tray), with its turns. */
export function put(
  play: Play,
  k: number,
  at: At | null,
  turns?: number,
): Play {
  const items = play.items.map((item, i) =>
    i === k ? { turns: turns ?? item.turns, at } : item,
  );
  const order = play.order.filter((i) => i !== k);
  return { items, order: at ? [...order, k] : order };
}

/** Whether piece `k` can lie at `at`, all others staying where they are. */
export const fits = (
  d: PatchData,
  play: Play,
  k: number,
  at: At,
  turns?: number,
): boolean => "on" in cover(d, placesOf(put(play, k, at, turns)));

/** How far a dropped piece may jump to its place, in cells. */
const SNAP = 0.8;

/** The nearest place to `p` (a corner anywhere) where piece `k` fits. */
export function nearestFit(
  d: PatchData,
  play: Play,
  k: number,
  p: At,
): At | null {
  let best: At | null = null;
  let least = SNAP;
  for (const x of [Math.floor(p.x), Math.ceil(p.x)])
    for (const y of [Math.floor(p.y), Math.ceil(p.y)]) {
      const far = Math.hypot(p.x - x, p.y - y);
      if (far >= least || !fits(d, play, k, { x, y })) continue;
      least = far;
      best = { x, y };
    }
  return best;
}

/** The place where piece `k` covers the tapped cell, its middle first. */
export function fitOver(
  d: PatchData,
  play: Play,
  k: number,
  [x, y]: Cell,
): At | null {
  const rows = lying(d, k, play.items[k]?.turns ?? 0);
  const [w, h] = sizeOf(rows);
  const off = ([a, b]: Cell) => Math.hypot(a + 0.5 - w / 2, b + 0.5 - h / 2);
  for (const [a, b] of cellsOf(rows).sort((p, q) => off(p) - off(q))) {
    const at = { x: x - a, y: y - b };
    if (fits(d, play, k, at)) return at;
  }
  return null;
}

/**
 * Piece `k` turned a quarter. On the board it stays when it still fits; else
 * it goes back to the tray.
 */
export function turn(d: PatchData, play: Play, k: number): Play {
  const item = play.items[k];
  if (!item) return play;
  const turns = item.turns + 1;
  if (!item.at) {
    const items = play.items.map((o, i) => (i === k ? { ...o, turns } : o));
    return { ...play, items };
  }
  const stays = fits(d, play, k, item.at, turns);
  return put(play, k, stays ? item.at : null, turns);
}

/** The submission once every piece is in place, else null. */
export function submissionOf(play: Play): { place: Placed[] } | null {
  const place = placesOf(play);
  return place.every((p) => p !== null) ? { place } : null;
}

/** The fewest turns from now on that end at `rot`. */
const turnsTo = (now: number, rot: number) =>
  now + ((((rot - now) % 4) + 4) % 4);

/** A review's board, only when verify accepts it; else the start. */
export function reviewPlay(d: PatchData, submission: unknown): Play {
  const place = (submission as { place?: unknown } | null)?.place;
  if (!Array.isArray(place) || !check(d, place).ok) return startOf(d);
  // From the top down, for admin's step by step solution.
  const order = [...place.keys()].sort(
    (a, b) => place[a].y - place[b].y || place[a].x - place[b].x,
  );
  return {
    items: place.map(({ rot, x, y }) => ({ turns: rot, at: { x, y } })),
    order,
  };
}

/** `place` put piece `k` down; `back` took it off because the rest can't be
 * filled around it; `other` took it off only to try another way. */
export type Hint = { kind: "place" | "back" | "other"; k: number; play: Play };

/**
 * The next step from any board. All searches of one press share a budget; when
 * it runs out nobody knows whether the board can still be filled, so the known
 * solution leads instead. `known` is that solution (core `complete`).
 */
export function nextHint(
  d: PatchData,
  play: Play,
  known: () => readonly Placed[] | null,
  budget = BUDGET,
): Hint | null {
  const steps = { left: budget };
  const add = (full: readonly Placed[]): Hint | null => {
    const k = full
      .flatMap((_, i) => (play.items[i]?.at ? [] : i))
      .sort((a, b) => rank(full[a]) - rank(full[b]))[0];
    const p = full[k ?? -1];
    if (k === undefined || !p) return null;
    const turns = turnsTo(play.items[k]?.turns ?? 0, p.rot);
    return { kind: "place", k, play: put(play, k, { x: p.x, y: p.y }, turns) };
  };
  const off = (kind: "back" | "other", k: number): Hint => ({
    kind,
    k,
    play: put(play, k, null),
  });

  const now = complete(d, placesOf(play), steps);
  if (Array.isArray(now)) return add(now);
  const latest = [...play.order].reverse();
  const last = latest[0];
  if (now === "none") {
    if (last === undefined) return null;
    for (const k of latest) {
      const rest = complete(d, placesOf(put(play, k, null)), steps);
      if (Array.isArray(rest)) return off("back", k);
      if (rest === "unknown") break;
    }
    // Several are in the way: nothing says that it is this one.
    return off("other", last);
  }

  const full = known();
  if (!full) return last === undefined ? null : off("other", last);
  // Pieces that are alike may stand in for each other.
  const same = (k: number, p: Placed | null, j: number) =>
    p !== null &&
    likeness(pieceOf(d, k)) === likeness(pieceOf(d, j)) &&
    spots(d, k, p) === spots(d, j, full[j]);
  const free = new Set(full.keys());
  const wrong: number[] = [];
  for (const k of latest) {
    const p = placedOf(play.items[k] as Item);
    const j = [...free].find((i) => same(k, p, i));
    if (j === undefined) wrong.push(k);
    else free.delete(j);
  }
  if (wrong[0] !== undefined) return off("other", wrong[0]);
  // Every place left, given to a piece that is alike.
  const lent = [...full];
  for (const j of free) {
    const k = play.items.findIndex(
      (item, i) =>
        !item.at && likeness(pieceOf(d, i)) === likeness(pieceOf(d, j)),
    );
    const p = full[j];
    if (k < 0 || !p) continue;
    const rot = [0, 1, 2, 3].find(
      (r) => spots(d, k, { ...p, rot: r }) === spots(d, j, p),
    );
    if (rot === undefined) continue;
    lent[k] = { ...p, rot };
    return add(lent.map((q, i) => (i === k ? q : { ...q, y: 99 })));
  }
  return null;
}

const rank = (p: Placed | undefined) => (p ? p.y * 100 + p.x : 0);
const spots = (d: PatchData, k: number, p: Placed | undefined): string =>
  p
    ? cellsOf(turned(pieceOf(d, k), p.rot))
        .map(([x, y]) => `${x + p.x},${y + p.y}`)
        .join(" ")
    : "";

// ---- The picture: the outline on top, the tray under it, in cells ----

/** A piece in the tray is drawn this much smaller. */
export const SMALL = 0.45;
/** Between the outline and the tray, and around a piece in its slot. */
const GAP = 0.35;
const ROOM = 0.32;

export type Layout = {
  across: number;
  down: number;
  /** Where the outline begins, from the left. */
  left: number;
  tray: { y: number; h: number };
  slot: number;
  /** The middle of each piece's slot. */
  slots: readonly At[];
};

export function layoutOf(d: PatchData, least = 6): Layout {
  const [w, h] = sizeOf(d.rows);
  const n = d.pieces.length;
  const longest = Math.max(...d.pieces.flatMap((p) => sizeOf(p)));
  const slot = longest * SMALL + ROOM;
  const across = Math.max(w, least);
  const per = Math.min(n, Math.max(1, Math.floor(across / slot)));
  const lines = Math.ceil(n / per);
  const y = h + GAP;
  const slots = d.pieces.map((_, k) => {
    const line = Math.floor(k / per);
    // The last line may be shorter: centered too.
    const many = line === lines - 1 ? n - line * per : per;
    return {
      x: across / 2 + ((k % per) + 0.5 - many / 2) * slot,
      y: y + (line + 0.5) * slot,
    };
  });
  const tray = { y, h: lines * slot };
  return {
    across,
    down: y + tray.h,
    left: (across - w) / 2,
    tray,
    slot,
    slots,
  };
}

/**
 * The edge of a group of cells as a path, `inset` inside it, its corners
 * rounded by `r`. Cells that only touch at a corner stay apart.
 */
export function edgePath(
  cells: readonly Cell[],
  inset: number,
  r: number,
): string {
  const has = new Set(cells.map(String));
  // Every open side as a step along it, the cells on its right hand.
  const next = new Map<string, Cell[]>();
  const add = (x: number, y: number, dir: Cell) => {
    const key = `${x},${y}`;
    next.set(key, [...(next.get(key) ?? []), dir]);
  };
  for (const [x, y] of cells) {
    if (!has.has(`${x},${y - 1}`)) add(x, y, [1, 0]);
    if (!has.has(`${x + 1},${y}`)) add(x + 1, y, [0, 1]);
    if (!has.has(`${x},${y + 1}`)) add(x + 1, y + 1, [-1, 0]);
    if (!has.has(`${x - 1},${y}`)) add(x, y + 1, [0, -1]);
  }
  let path = "";
  for (;;) {
    const from = [...next.keys()][0];
    if (from === undefined) return path;
    const [x0 = 0, y0 = 0] = from.split(",").map(Number);
    const steps: { x: number; y: number; dir: Cell }[] = [];
    let [x, y] = [x0, y0];
    let dir: Cell | undefined;
    do {
      const ways: Cell[] = next.get(`${x},${y}`) ?? [];
      // Two ways on where cells touch at a corner: the right turn.
      const [px, py] = dir ?? [0, 0];
      const right = ways.find(([a, b]) => a === -py && b === px);
      dir = right ?? ways[0];
      if (!dir) break;
      const rest = ways.filter((o) => o !== dir);
      if (rest.length > 0) next.set(`${x},${y}`, rest);
      else next.delete(`${x},${y}`);
      steps.push({ x, y, dir });
      x += dir[0];
      y += dir[1];
    } while (x !== x0 || y !== y0);
    let part = "";
    for (const [i, s] of steps.entries()) {
      const [ax, ay] = (steps.at(i - 1) as (typeof steps)[0]).dir;
      const [bx, by] = s.dir;
      if (ax === bx && ay === by) continue;
      const cx = s.x + inset * (-ay - by);
      const cy = s.y + inset * (ax + bx);
      part += `${part ? "L" : "M"}${num(cx - r * ax)} ${num(cy - r * ay)}`;
      part += `Q${num(cx)} ${num(cy)} ${num(cx + r * bx)} ${num(cy + r * by)}`;
    }
    path += `${part}Z`;
  }
}
const num = (n: number) => String(Math.round(n * 1000) / 1000);
