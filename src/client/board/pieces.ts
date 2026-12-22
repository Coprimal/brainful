import {
  type Cell,
  cellsOf,
  cover,
  type PieceSet,
  type Placed,
  turned,
} from "../../core/pieces.ts";

// The pure part of a board that pieces are laid on: where each piece is and
// which way round, what a drop or a tap does with it, and where all of it is
// drawn. A place is legal when the core's `cover` says so, so the views and
// verify agree. No DOM, no i18n.

/** The top left corner of a piece's box, in board cells. */
export type At = { x: number; y: number };
/** `turns` only ever grows, so a piece always turns the same way. */
export type Item = { turns: number; at: At | null };
export type Play = {
  items: readonly Item[];
  /** The placed pieces, the latest last. */
  order: readonly number[];
};

export const startOf = (d: PieceSet): Play => ({
  items: d.pieces.map(() => ({ turns: 0, at: null })),
  order: [],
});

export const pieceOf = (d: PieceSet, k: number): string[] => d.pieces[k] ?? [];
/** A piece's picture as it lies after `turns`. */
export const lying = (d: PieceSet, k: number, turns: number): string[] =>
  turned(pieceOf(d, k), turns % 4);
export const sizeOf = (rows: readonly string[]): [number, number] => [
  rows[0]?.length ?? 0,
  rows.length,
];

export const placedOf = ({ turns, at }: Item): Placed | null =>
  at && { rot: turns % 4, ...at };
export const placesOf = (play: Play) => play.items.map(placedOf);

/** Which piece lies on each cell ("x,y"). */
export function coverOf(d: PieceSet, play: Play): Map<string, number> {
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
  d: PieceSet,
  play: Play,
  k: number,
  at: At,
  turns?: number,
): boolean => "on" in cover(d, placesOf(put(play, k, at, turns)));

/** How far a dropped piece may jump to its place, in cells. */
const SNAP = 0.8;

/** The nearest place to `p` (a corner anywhere) where piece `k` fits. */
export function nearestFit(
  d: PieceSet,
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
  d: PieceSet,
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
export function turn(d: PieceSet, play: Play, k: number): Play {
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

/** The fewest turns from now on that end at `rot`. */
export const turnsTo = (now: number, rot: number) =>
  now + ((((rot - now) % 4) + 4) % 4);

// ---- The picture: the board on top, the tray under it, in cells ----

/** A piece in the tray is drawn this much smaller. */
export const SMALL = 0.45;
/** Between the board and the tray, and around a piece in its slot. */
const GAP = 0.35;
const ROOM = 0.32;

export type Layout = {
  across: number;
  down: number;
  /** Where the board begins, from the left. */
  left: number;
  tray: { y: number; h: number };
  slot: number;
  /** The middle of each piece's slot. */
  slots: readonly At[];
};

export function layoutOf(d: PieceSet, least = 6): Layout {
  const [w, h] = sizeOf(d.rows);
  const n = d.pieces.length;
  // Small pieces keep their distance too: room for the digit and a finger.
  const longest = Math.max(3, ...d.pieces.flatMap((p) => sizeOf(p)));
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
