import type { Difficulty } from "../level.ts";
import { DAILY_FACTOR, NO_HINT_STARS, SOLVE_STARS } from "./rules.ts";

/**
 * The stars a solve earns, as its two ledger rows: `solve` (difficulty and
 * no-hint bonus) and `daily` (what the Puzzle of the Day adds on top). Only
 * the first solve of a level earns any.
 */
export function earnFor(solve: {
  difficulty: Difficulty;
  hinted: boolean;
  isDaily: boolean;
  firstSolve: boolean;
}): { solve: number; daily: number } {
  if (!solve.firstSolve) return { solve: 0, daily: 0 };
  const stars =
    SOLVE_STARS[solve.difficulty] + (solve.hinted ? 0 : NO_HINT_STARS);
  return {
    solve: stars,
    daily: solve.isDaily ? stars * (DAILY_FACTOR - 1) : 0,
  };
}
