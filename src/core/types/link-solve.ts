import type { Line, LinkData } from "./link-sim.ts";
import { levelProblem } from "./link-sim.ts";

// Solves link levels by the ways between cells. In a finished board a dot has
// one way in use and any other cell two, so a cell with no way to spare needs
// all it has left, and a cell with enough shuts the rest. That alone solves a
// `direct` level; the search tries a way only where nothing is forced.

/** Boards the search may look at. A 7x7 level needs a few dozen. */
const BUDGET = 5000;

const OPEN = 0;
const USED = 1;
const SHUT = 2;

type Board = {
  /** How many ways each cell needs: 1 for a dot, else 2. */
  need: number[];
  /** The pair of a dot, else -1. */
  pair: number[];
  /** Each way joins two cells side by side. */
  ways: [number, number][];
  /** The ways of each cell. */
  at: number[][];
};

function boardOf({ w, h, pairs }: LinkData): Board {
  const n = w * h;
  const need: number[] = new Array(n).fill(2);
  const pair: number[] = new Array(n).fill(-1);
  for (const [p, { a, b }] of pairs.entries())
    for (const { x, y } of [a, b]) {
      need[y * w + x] = 1;
      pair[y * w + x] = p;
    }
  const ways: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (i % w < w - 1) ways.push([i, i + 1]);
    if (i + w < n) ways.push([i, i + w]);
  }
  const at = Array.from({ length: n }, (_, i) =>
    ways.flatMap(([a, b], k) => (a === i || b === i ? [k] : [])),
  );
  return { need, pair, ways, at };
}

/**
 * Draws and shuts every way that is forced, in place. False when the board
 * cannot be finished: a cell short of ways, a ring, or two pairs joined.
 */
function force({ need, pair, ways, at }: Board, state: number[]): boolean {
  for (;;) {
    // The part of a line each cell is on (its root), and that part's pair.
    const root = need.map((_, i) => i);
    const owner = [...pair];
    const find = (i: number): number => {
      let r = i;
      while (root[r] !== r) r = root[r] as number;
      return r;
    };
    const fits = (k: number): boolean => {
      const [a, b] = (ways[k] as [number, number]).map(find) as [
        number,
        number,
      ];
      const [p, q] = [owner[a] as number, owner[b] as number];
      return a !== b && (p < 0 || q < 0 || p === q);
    };
    const join = (k: number): boolean => {
      if (!fits(k)) return false;
      const [a, b] = (ways[k] as [number, number]).map(find) as [
        number,
        number,
      ];
      owner[a] = Math.max(owner[a] as number, owner[b] as number);
      root[b] = a;
      return true;
    };
    for (const [k, s] of state.entries())
      if (s === USED && !join(k)) return false;
    let moved = false;
    for (const [k, s] of state.entries())
      if (s === OPEN && !fits(k)) {
        state[k] = SHUT;
        moved = true;
      }
    for (const [i, ks] of at.entries()) {
      const open = ks.filter((k) => state[k] === OPEN);
      const left =
        (need[i] as number) - ks.filter((k) => state[k] === USED).length;
      if (left < 0 || open.length < left) return false;
      if (open.length === 0) continue;
      if (left > 0 && open.length > left) continue;
      moved = true;
      for (const k of open) {
        if (left > 0 && !join(k)) return false;
        state[k] = left > 0 ? USED : SHUT;
      }
    }
    if (!moved) return true;
  }
}

/** The way to try next: where a cell has the fewest to choose from. */
function pick({ need, at }: Board, state: number[]): number {
  let best = -1;
  let least = Number.POSITIVE_INFINITY;
  for (const [i, ks] of at.entries()) {
    const open = ks.filter((k) => state[k] === OPEN);
    // The end of a line first: a cell with one way to go.
    const left =
      (need[i] as number) - ks.filter((k) => state[k] === USED).length;
    const score = open.length + (left > 1 ? 10 : 0);
    if (open.length > 0 && score < least) {
      least = score;
      best = open[0] as number;
    }
  }
  return best;
}

/** The lines of a finished board, each from its pair's `a`. */
function linesOf(d: LinkData, { ways, at }: Board, state: number[]): Line[] {
  return d.pairs.map(({ a }) => {
    let cell = a.y * d.w + a.x;
    let from = -1;
    const line: Line = [];
    for (;;) {
      line.push([cell % d.w, Math.floor(cell / d.w)]);
      const k = (at[cell] as number[]).find(
        (o) => state[o] === USED && o !== from,
      );
      if (k === undefined) return line;
      const [p, q] = ways[k] as [number, number];
      cell = p === cell ? q : p;
      from = k;
    }
  });
}

export type Found = {
  /** Up to `limit` ways to finish the board. */
  lines: Line[][];
  /** The budget ran out: there may be more. */
  spent: boolean;
  /** Boards looked at. */
  steps: number;
};

/** Looks for up to `limit` answers of a sound level. */
export function search(d: LinkData, limit: number, budget = BUDGET): Found {
  const board = boardOf(d);
  const out: Found = { lines: [], spent: false, steps: 0 };
  const go = (state: number[]): void => {
    if (out.lines.length >= limit || out.spent) return;
    if (out.steps >= budget) {
      out.spent = true;
      return;
    }
    out.steps++;
    if (!force(board, state)) return;
    const k = pick(board, state);
    if (k < 0) {
      out.lines.push(linesOf(d, board, state));
      return;
    }
    for (const s of [USED, SHUT]) {
      const next = [...state];
      next[k] = s;
      go(next);
    }
  };
  go(board.ways.map(() => OPEN));
  return out;
}

/** A line for each pair that fills the board, or null (none, or not found). */
export const solve = (d: LinkData): Line[] | null =>
  search(d, 1).lines[0] ?? null;

export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data)) return "none";
  const { lines, spent } = search(data as LinkData, 2);
  if (lines.length > 1) return "multiple";
  if (spent) return "unknown";
  return lines.length === 1 ? "unique" : "none";
}

/**
 * Whether drawing what is forced, one step after another, solves it (a line's
 * end with one way on, or a cell with only two ways in), and no line has to go
 * a longer way round than its dots ask for.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as LinkData;
  const lines = search(d, 1, 1).lines[0];
  return !!lines?.every((line, i) => {
    const { a, b } = d.pairs[i] as LinkData["pairs"][0];
    return line.length === 1 + Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  });
}
