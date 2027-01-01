import type { Cell, TrailData } from "./trail-sim.ts";
import { blocked, check, levelProblem } from "./trail-sim.ts";

/** Search steps before the solver gives up ("unknown"). */
const BUDGET = 2_000_000;
/**
 * The budget of `another` and `rate`, for boards a player draws. Smaller than
 * the solver's: the board's hint runs the same search, so on a board that got
 * a finished check it finds its first path within these steps, and the Hint
 * button cannot freeze for long.
 */
export const DRAWN_BUDGET = 500_000;
const DIRS: Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

type Search = { found: Cell[][]; spent: boolean; steps: number };

/** Depth-first search for up to `limit` solutions, all different. */
export function search(d: TrailData, limit: number, budget: number): Search {
  const { w, h } = d;
  const k = d.clues.length;
  const clue: number[] = new Array(w * h).fill(0);
  for (const c of d.clues) clue[c.y * w + c.x] = c.n;
  const seen: boolean[] = new Array(w * h).fill(false);
  const neighbours = (i: number): number[] => {
    const x = i % w;
    const y = (i - x) / w;
    const out: number[] = [];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      if (blocked(d, [x, y], [nx, ny])) continue;
      out.push(ny * w + nx);
    }
    return out;
  };
  const adj = Array.from({ length: w * h }, (_, i) => neighbours(i));

  // Every unvisited cell must stay reachable from the head.
  const reachesAll = (head: number, left: number): boolean => {
    const mark = new Set<number>([head]);
    const stack = [head];
    while (stack.length > 0) {
      for (const j of adj[stack.pop() as number] as number[])
        if (!seen[j] && !mark.has(j)) {
          mark.add(j);
          stack.push(j);
        }
    }
    return mark.size - 1 === left;
  };

  let steps = 0;
  const found: Cell[][] = [];
  const stack: number[] = [];
  const go = (head: number, count: number, next: number): void => {
    if (found.length >= limit || steps > budget) return;
    steps++;
    if (count === w * h) {
      if (next === k && clue[head] === k) {
        found.push(stack.map((i) => [i % w, Math.floor(i / w)] as Cell));
      }
      return;
    }
    if (!reachesAll(head, w * h - count)) return;
    for (const j of adj[head] as number[]) {
      if (seen[j]) continue;
      const n = clue[j] as number;
      if (n !== 0 && n !== next + 1) continue;
      seen[j] = true;
      stack.push(j);
      go(j, count + 1, n === 0 ? next : n);
      stack.pop();
      seen[j] = false;
    }
  };

  const start = clue.indexOf(1);
  seen[start] = true;
  stack.push(start);
  go(start, 1, 1);
  return { found, spent: steps > budget, steps };
}

/**
 * What the plain rules settle, without trying anything out. They look at the
 * sides between cells, and each round uses what the rounds before settled: the
 * path crosses two sides of a cell (one of the first and the last number), it
 * never closes a loop, and no piece of it joins numbers that do not follow each
 * other, or 1 and the last number while cells are left.
 */
export function settle(d: TrailData): {
  /** The path from 1 on, as far as it is settled. */
  path: Cell[];
  rounds: number;
  /** The sides that stay open. */
  open: number;
} {
  const { w, h, clues } = d;
  const clue = new Map(clues.map((c) => [c.y * w + c.x, c.n]));
  /** The two cells of each side that no wall blocks. */
  const sides: [number, number][] = [];
  for (let i = 0; i < w * h; i++) {
    const at: Cell = [i % w, Math.floor(i / w)];
    const right: Cell = [at[0] + 1, at[1]];
    const down: Cell = [at[0], at[1] + 1];
    if (right[0] < w && !blocked(d, at, right)) sides.push([i, i + 1]);
    if (down[1] < h && !blocked(d, at, down)) sides.push([i, i + w]);
  }
  /** Whether the path crosses each side; undefined: open. */
  const crossed: (boolean | undefined)[] = sides.map(() => undefined);
  const around = Array.from({ length: w * h }, (_, i) =>
    [...sides.keys()].filter((s) => sides[s]?.includes(i)),
  );

  /** The piece that ends in cell `i`, from there on. */
  const pieceFrom = (i: number): number[] => {
    const piece = [i];
    for (const at of piece)
      for (const s of around[at] ?? []) {
        const to = sides[s]?.find((j) => j !== at) as number;
        if (crossed[s] && !piece.includes(to)) piece.push(to);
      }
    return piece;
  };
  const mayCross = ([a, b]: [number, number]): boolean => {
    const [from, to] = [pieceFrom(a), pieceFrom(b)];
    if (from.includes(b)) return false;
    const met = [...from.reverse(), ...to].flatMap((i) => clue.get(i) ?? []);
    const step = (met[1] ?? 0) - (met[0] ?? 0);
    return (
      met.length < 2 ||
      (Math.abs(step) === 1 &&
        met.every((n, k) => k === 0 || n - (met[k - 1] as number) === step) &&
        (met.length < clues.length || from.length + to.length === w * h))
    );
  };

  for (let rounds = 0; ; rounds++) {
    const news: (readonly [side: number, crossed: boolean])[] = [];
    for (const [i, all] of around.entries()) {
      const n = clue.get(i);
      const wanted = n === 1 || n === clues.length ? 1 : 2;
      const open = all.filter((s) => crossed[s] === undefined);
      const left = wanted - all.filter((s) => crossed[s]).length;
      if (left === 0) news.push(...open.map((s) => [s, false] as const));
      else if (left === open.length)
        news.push(...open.map((s) => [s, true] as const));
    }
    for (const [s, side] of sides.entries())
      if (crossed[s] === undefined && !mayCross(side)) news.push([s, false]);
    if (news.length === 0) {
      const start = [...clue].find(([, n]) => n === 1)?.[0] as number;
      return {
        path: pieceFrom(start).map((i): Cell => [i % w, Math.floor(i / w)]),
        rounds,
        open: crossed.filter((c) => c === undefined).length,
      };
    }
    for (const [s, c] of news) crossed[s] = c;
  }
}

/** Whether the plain rules alone (see `settle`) draw the whole path. */
export function direct(data: unknown): boolean {
  if (levelProblem(data) !== undefined) return false;
  const d = data as TrailData;
  return check(d, settle(d).path).ok;
}

/**
 * Count the solutions of a trail level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
  budget = BUDGET,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as TrailData, 2, budget);
  if (found.length > 1) return "multiple";
  if (spent) return "unknown";
  return found.length === 1 ? "unique" : "none";
}

/** The first solution path found (the only one of a unique level), or undefined. */
export function solve(data: unknown, budget = BUDGET): Cell[] | undefined {
  if (levelProblem(data) !== undefined) return undefined;
  return search(data as TrailData, 1, budget).found[0];
}

/**
 * The first solution found that is not `known` (a submission), even if the
 * budget ran out after it; "unique" when `known` is the only solution. A
 * `known` that is malformed or does not solve the board differs from every
 * solution, so any one found is the answer. "unknown" when the budget ran out
 * first, and when there is no solution at all (invalid data too). Never throws.
 */
export function another(
  data: unknown,
  known: unknown,
  budget = DRAWN_BUDGET,
): "unique" | "unknown" | { submission: { path: Cell[] } } {
  if (levelProblem(data) !== undefined) return "unknown";
  const d = data as TrailData;
  const drawn = (known as { path?: unknown } | null | undefined)?.path;
  const line = check(d, drawn).ok ? (drawn as Cell[]).join() : null;
  const { found, spent } = search(d, 2, budget);
  const other = found.find((path) => path.join() !== line);
  if (other) return { submission: { path: other } };
  return found.length === 1 && !spent ? "unique" : "unknown";
}
