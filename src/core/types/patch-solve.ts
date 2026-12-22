import {
  type Cell,
  cellsOf,
  cover,
  levelProblem,
  type PatchData,
  type Placed,
  turned,
} from "./patch-sim.ts";

// Fills the rest of a patch board, for the solution, the hints and the level
// check. A depth-first search: the first bare cell, row by row, must be the
// first cell of some piece, so each step tries each piece left that way, in
// each of its turns.

/** Steps before a search gives up. */
export const BUDGET = 50_000;

/** What is left of a budget; several searches may share one. */
export type Steps = { left: number };

type Turned = { rot: number; key: string; at: Cell; cells: readonly Cell[] };

/** A piece's turns that look different, each with its first cell. */
function turnsOf(piece: readonly string[]): Turned[] {
  const out: Turned[] = [];
  for (let rot = 0; rot < 4; rot++) {
    const rows = turned(piece, rot);
    const key = rows.join("/");
    if (out.some((o) => o.key === key)) continue;
    const cells = cellsOf(rows);
    out.push({ rot, key, cells, at: cells[0] ?? [0, 0] });
  }
  return out;
}

/** The same for two pieces that are alike, however they are drawn. */
export const likeness = (piece: readonly string[]): string =>
  turnsOf(piece)
    .map((o) => o.key)
    .sort()
    .join(" ");

/**
 * The placed pieces with the rest added so that the outline is full; "none"
 * when that can't be done, "unknown" when the steps ran out first.
 */
export function complete(
  d: PatchData,
  placed: readonly (Placed | null)[],
  steps: Steps = { left: BUDGET },
): Placed[] | "none" | "unknown" {
  const start = cover(d, placed);
  if (!("on" in start)) return "none";
  const out = d.pieces.map((_, k) => placed[k] ?? null);
  const turns = d.pieces.map(turnsOf);
  const alike = d.pieces.map(likeness);
  const order = cellsOf(d.rows);
  const bare = new Set(order.map(String).filter((c) => !start.on.has(c)));

  const search = (): boolean | "unknown" => {
    if (steps.left-- <= 0) return "unknown";
    const spot = order.find((c) => bare.has(String(c)));
    if (!spot) return true;
    const tried = new Set<string>();
    for (const [k, kinds] of turns.entries()) {
      const like = alike[k] ?? "";
      if (out[k] || tried.has(like)) continue;
      tried.add(like);
      for (const o of kinds) {
        const x = spot[0] - o.at[0];
        const y = spot[1] - o.at[1];
        const keys = o.cells.map(([cx, cy]) => `${cx + x},${cy + y}`);
        if (!keys.every((c) => bare.has(c))) continue;
        for (const c of keys) bare.delete(c);
        out[k] = { rot: o.rot, x, y };
        const done = search();
        if (done) return done;
        out[k] = null;
        for (const c of keys) bare.add(c);
      }
    }
    return false;
  };

  const done = search();
  if (done === "unknown") return "unknown";
  return done ? (out as Placed[]) : "none";
}

/** The most pieces of an easy level. */
const EASY_PIECES = 4;

/**
 * Whether the level is a few pieces that already lie the right way round and
 * go in without a guess: at each step some bare cell can be covered in one
 * way only. Every easy level is like this.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as PatchData;
  if (d.pieces.length > EASY_PIECES) return false;
  const bare = new Set(cellsOf(d.rows).map(String));
  const left = d.pieces.map((p) => ({ key: p.join("/"), cells: cellsOf(p) }));
  while (left.length > 0) {
    // The ways to cover each bare cell; pieces drawn alike count once.
    const ways = new Map<string, Map<string, { k: number; on: string[] }>>();
    for (const [k, { key, cells }] of left.entries())
      for (let y = 0; y < d.rows.length; y++)
        for (let x = 0; x < (d.rows[0]?.length ?? 0); x++) {
          const on = cells.map(([cx, cy]) => `${cx + x},${cy + y}`);
          if (!on.every((c) => bare.has(c))) continue;
          for (const c of on) {
            const of = ways.get(c) ?? new Map();
            ways.set(c, of.set(`${key}@${x},${y}`, { k, on }));
          }
        }
    const only = [...bare].map((c) => ways.get(c)).find((of) => of?.size === 1);
    const way = only && [...only.values()][0];
    if (!way) return false;
    left.splice(way.k, 1);
    for (const c of way.on) bare.delete(c);
  }
  return true;
}
