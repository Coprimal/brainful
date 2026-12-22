import {
  type Cell,
  connected,
  cover,
  type Placed,
  type Turned,
  turnsOf,
} from "../pieces.ts";
import {
  boardOf,
  boxOf,
  levelProblem,
  linesOf,
  type MirrorData,
  shapeOf,
} from "./mirror-sim.ts";

// Finds a mirror line for a set of pieces, for the solution, the hints and the
// level check. A depth-first search: each piece left is tried in every turn
// and every place where it touches what lies there already.

/** Places tried before a search gives up. */
export const BUDGET = 150_000;

/** What is left of a budget; several searches may share one. */
export type Steps = { left: number };

/** A place for every piece, in any direction from the first one. */
type Found = (place: readonly Placed[], cells: readonly Cell[]) => boolean;

const NEXT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Calls `found` for every way to add the pieces that are not `placed`, each
 * touching the shape so far, until it returns true. `within` says whether a
 * shape still has room. "unknown" when the steps ran out first.
 */
function search(
  pieces: readonly (readonly string[])[],
  placed: readonly (Placed | null)[],
  kinds: readonly (readonly Turned[])[],
  within: (cells: readonly Cell[]) => boolean,
  steps: Steps,
  found: Found,
): boolean | "unknown" {
  const out = pieces.map((_, k) => placed[k] ?? null);
  const alike = kinds.map((turns) =>
    turns
      .map((t) => t.key)
      .sort()
      .join(" "),
  );
  const go = (cells: readonly Cell[]): boolean | "unknown" => {
    if (out.every((p) => p !== null)) return found(out as Placed[], cells);
    const on = new Set(cells.map(String));
    const edge = new Map<string, Cell>();
    for (const [x, y] of cells)
      for (const [dx, dy] of NEXT) {
        const c = [x + dx, y + dy] as const;
        if (!on.has(String(c))) edge.set(String(c), c);
      }
    const tried = new Set<string>();
    for (const [k, turns] of kinds.entries()) {
      const like = alike[k] ?? "";
      if (out[k] || tried.has(like)) continue;
      tried.add(like);
      const next: { p: Placed; all: Cell[]; size: number }[] = [];
      const seen = new Set<string>();
      for (const t of turns)
        for (const [ex, ey] of edge.values())
          for (const [cx, cy] of t.cells) {
            const p = { rot: t.rot, x: ex - cx, y: ey - cy };
            const key = `${p.rot} ${p.x} ${p.y}`;
            if (seen.has(key)) continue;
            seen.add(key);
            if (steps.left-- <= 0) return "unknown";
            const more = t.cells.map(([a, b]) => [a + p.x, b + p.y] as const);
            if (more.some((c) => on.has(String(c)))) continue;
            const all = [...cells, ...more];
            if (!within(all)) continue;
            const { w, h } = boxOf(all);
            next.push({ p, all, size: w * h });
          }
      // Compact shapes first, and from left to right: they look better.
      next.sort((a, b) => a.size - b.size || b.p.x - a.p.x);
      for (const { p, all } of next) {
        out[k] = p;
        const done = go(all);
        if (done) return done;
        out[k] = null;
      }
    }
    return false;
  };
  return go(shapeOf({ pieces: pieces as string[][] }, placed));
}

/**
 * The placed pieces with the rest added so that the whole has a mirror line;
 * "none" when that can't be done, "unknown" when the steps ran out first.
 */
export function complete(
  d: MirrorData,
  placed: readonly (Placed | null)[],
  steps: Steps = { left: BUDGET },
): Placed[] | "none" | "unknown" {
  if (!("on" in cover(boardOf(d), placed))) return "none";
  const free = !placed.some((p) => p);
  // On an empty board only the size of the shape counts; it is moved to the
  // middle at the end.
  const within = free
    ? (cells: readonly Cell[]) => {
        const { w, h } = boxOf(cells);
        return w <= d.w && h <= d.h;
      }
    : (cells: readonly Cell[]) =>
        cells.every(([x, y]) => x >= 0 && y >= 0 && x < d.w && y < d.h);
  let full: Placed[] | null = null;
  const found: Found = (place, cells) => {
    if (linesOf(cells).length === 0 || !connected(cells)) return false;
    const { x, y, w, h } = boxOf(cells);
    const dx = free ? Math.floor((d.w - w) / 2) - x : 0;
    const dy = free ? Math.floor((d.h - h) / 2) - y : 0;
    full = place.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
    return true;
  };
  const kinds = d.pieces.map(turnsOf);
  // First without turning any piece: that is easier to follow.
  for (const turns of [kinds.map((k) => k.slice(0, 1)), kinds]) {
    // Turning the whole shape changes nothing, unless the board is no square.
    const starts = free ? (turns[0] ?? []).slice(0, d.w === d.h ? 1 : 2) : [];
    const from = free
      ? starts.map((s) => [{ rot: s.rot, x: 0, y: 0 }])
      : [placed];
    for (const start of from) {
      if (!within(shapeOf(d, start))) continue;
      const done = search(d.pieces, start, turns, within, steps, found);
      if (done === "unknown") return "unknown";
      if (full) return full;
    }
  }
  return "none";
}

/** How many ways there are to join the pieces, the first one lying still, and
 * how many of them have a mirror line; null when there are too many. Both also
 * measure how hard a level is; pieces that are alike make the counts less exact. */
export function ways(
  d: MirrorData,
  turning: boolean,
  steps: Steps = { left: BUDGET },
): { all: number; good: number } | null {
  const kinds = d.pieces.map((p) => turnsOf(p).slice(0, turning ? 4 : 1));
  const seen = new Set<string>();
  let good = 0;
  const done = search(
    d.pieces,
    [{ rot: 0, x: 0, y: 0 }],
    kinds,
    (cells) => {
      const { w, h } = boxOf(cells);
      return w <= d.w && h <= d.h;
    },
    steps,
    (place, cells) => {
      const key = place.map((p) => `${p.rot} ${p.x} ${p.y}`).join();
      if (!seen.has(key) && linesOf(cells).length > 0) good++;
      seen.add(key);
      return false;
    },
  );
  return done === "unknown" ? null : { all: seen.size, good };
}

/**
 * Whether the level is two pieces that already lie the right way round, with
 * more than one way to a mirror line. Every easy level is like this.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as MirrorData;
  return d.pieces.length === 2 && (ways(d, false)?.good ?? 0) >= 2;
}
