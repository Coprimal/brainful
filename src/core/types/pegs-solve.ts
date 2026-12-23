import {
  after,
  type Board,
  boardOf,
  countOf,
  type Jump,
  levelProblem,
  type Pegs,
  type PegsData,
  waysOn,
} from "./pegs-sim.ts";

// The search of a pegs level: depth first over the positions, each looked at
// once, and the proof that no jump can lose. Every jump takes a peg off, so no
// play is longer than the pegs.

/** Positions looked at before the search gives up (12 pegs need up to 7,580). */
const BUDGET = 20_000;

const keyOf = (pegs: Pegs): string => pegs.map(Number).join("");

/** The jumps that leave a single peg from here; null when there is no way,
 * "unknown" when the budget is used up. */
export function finish(b: Board, start: Pegs): Jump[] | null | "unknown" {
  const lost = new Set<string>();
  const path: Jump[] = [];
  let seen = 0;
  const go = (pegs: Pegs, left: number): boolean => {
    if (left === 1) return true;
    const key = keyOf(pegs);
    if (lost.has(key) || ++seen > BUDGET) return false;
    for (const j of waysOn(b, pegs)) {
      path.push(j);
      if (go(after(pegs, j), left - 1)) return true;
      path.pop();
    }
    lost.add(key);
    return false;
  };
  if (go(start, countOf(start))) return path;
  return seen > BUDGET ? "unknown" : null;
}

/** Easy: no jump can lose, whatever the player takes. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const b = boardOf(data as PegsData);
  const seen = new Set<string>();
  const safe = (pegs: Pegs, left: number): boolean => {
    if (left === 1) return true;
    const key = keyOf(pegs);
    if (seen.has(key)) return true;
    if (seen.size >= BUDGET) return false;
    seen.add(key);
    const ways = waysOn(b, pegs);
    return ways.length > 0 && ways.every((j) => safe(after(pegs, j), left - 1));
  };
  return safe(b.pegs, countOf(b.pegs));
}
