import type { Cell, TrailData } from "./trail-sim.ts";
import { blocked, levelProblem } from "./trail-sim.ts";

const BUDGET = 2_000_000;
const DIRS: Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Count the solutions of a trail level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const d = data as TrailData;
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
  const go = (head: number, count: number, next: number): void => {
    if (found > 1 || steps > BUDGET) return;
    steps++;
    if (count === w * h) {
      if (next === k && clue[head] === k) found++;
      return;
    }
    if (!reachesAll(head, w * h - count)) return;
    for (const j of adj[head] as number[]) {
      if (seen[j]) continue;
      const n = clue[j] as number;
      if (n !== 0 && n !== next + 1) continue;
      seen[j] = true;
      go(j, count + 1, n === 0 ? next : n);
      seen[j] = false;
    }
  };

  const start = clue.indexOf(1);
  seen[start] = true;
  go(start, 1, 1);
  if (found > 1) return "multiple";
  if (steps > BUDGET) return "unknown";
  return found === 1 ? "unique" : "none";
}
