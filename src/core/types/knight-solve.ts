import {
  type Board,
  boardOf,
  type KnightData,
  levelProblem,
  type Walk,
  waysOn,
} from "./knight-sim.ts";

// The search for a tour, and whether a level can be played without a guess.

/** Jumps tried before giving up. */
export const BUDGET = 50_000;

/**
 * Whether the squares left rule a tour out. Each one needs a way in and a way
 * out, except the last, which needs only a way in; and since every jump goes
 * to the other color of the chessboard, the two colors must take turns.
 */
function hopeless(b: Board, used: readonly boolean[], at: number): boolean {
  const dark = (i: number) => (i + Math.floor(i / b.w) * (b.w + 1)) % 2;
  let ends = 0;
  let other = 0;
  let same = 0;
  for (let i = 0; i < b.open.length; i++) {
    if (!b.open[i] || used[i]) continue;
    if (dark(i) === dark(at)) same++;
    else other++;
    let ways = 0;
    for (const n of b.near[i] ?? []) if (!used[n] || n === at) ways++;
    if (ways === 0) return true;
    if (ways === 1) ends++;
  }
  return ends > 1 || other < same || other > same + 1;
}

/**
 * `walk` carried on to a full tour; null when there is none, "unknown" when
 * the budget ran out before that was known. The square with the fewest ways
 * on is tried first.
 */
export function finish(
  b: Board,
  walk: Walk,
  budget = BUDGET,
): number[] | null | "unknown" {
  const out = [...walk];
  const used = b.open.map((_, i) => walk.includes(i));
  let left = budget;
  const free = (i: number) =>
    (b.near[i] ?? []).reduce((n, k) => n + (used[k] ? 0 : 1), 0);
  const search = (at: number): boolean => {
    if (out.length === b.size) return true;
    if (hopeless(b, used, at)) return false;
    const next = (b.near[at] ?? [])
      .filter((i) => !used[i])
      .map((i) => ({ i, ways: free(i) }))
      .sort((p, q) => p.ways - q.ways);
    for (const { i } of next) {
      if (left-- <= 0) return false;
      used[i] = true;
      out.push(i);
      if (search(i)) return true;
      out.pop();
      used[i] = false;
    }
    return false;
  };
  if (search(walk[walk.length - 1] ?? b.start)) return out;
  return left < 0 ? "unknown" : null;
}

/** Few enough squares for every play to be followed to its end. */
const DIRECT_SQUARES = 12;

/** Whether nothing the player does can go wrong: every play ends in a tour. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const b = boardOf(data as KnightData);
  if (b.size > DIRECT_SQUARES) return false;
  const safe = (walk: Walk): boolean => {
    if (walk.length === b.size) return true;
    const ways = waysOn(b, walk);
    return ways.length > 0 && ways.every((i) => safe([...walk, i]));
  };
  return safe([b.start]);
}
