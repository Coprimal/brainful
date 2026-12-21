import type { Cell, TrailData } from "./trail-sim.ts";
import { blocked, levelProblem } from "./trail-sim.ts";

const BUDGET = 2_000_000;
const DIRS: Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

type Search = { found: number; spent: boolean; first: Cell[] | undefined };

/** Depth-first search for up to `limit` solutions; keeps the first one found. */
function search(d: TrailData, limit: number): Search {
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
  let found = 0;
  let first: Cell[] | undefined;
  const stack: number[] = [];
  const go = (head: number, count: number, next: number): void => {
    if (found >= limit || steps > BUDGET) return;
    steps++;
    if (count === w * h) {
      if (next === k && clue[head] === k) {
        found++;
        first ??= stack.map((i) => [i % w, Math.floor(i / w)] as Cell);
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
  return { found, spent: steps > BUDGET, first };
}

/**
 * Count the solutions of a trail level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as TrailData, 2);
  if (found > 1) return "multiple";
  if (spent) return "unknown";
  return found === 1 ? "unique" : "none";
}

/** The first solution path found (the only one of a unique level), or undefined. */
export function solve(data: unknown): Cell[] | undefined {
  if (levelProblem(data) !== undefined) return undefined;
  return search(data as TrailData, 1).first;
}
