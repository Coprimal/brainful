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

type Search = { found: Cell[][]; spent: boolean };

/** Depth-first search for up to `limit` solutions, all different. */
function search(d: TrailData, limit: number, budget: number): Search {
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
  return { found, spent: steps > budget };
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
