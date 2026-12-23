import type { Difficulty, LocaleText } from "./level.ts";

// Provisional: phase 33 of the v1-types plan replaces this estimate.

/**
 * How hard a board is; `score` goes from 0 (easy) to 100. A type's `rate`
 * answers "unrated" instead when its budget is spent.
 */
export type Rating = {
  difficulty: Difficulty;
  score: number;
  reason: LocaleText;
};

/** `cuts`: the scores where medium and hard begin, each cut included. */
export function rateBy(
  score: number,
  cuts: readonly [medium: number, hard: number],
  reason: LocaleText,
): Rating {
  const kept = Math.min(100, Math.max(0, score));
  const [medium, hard] = cuts;
  const difficulty = kept >= hard ? "hard" : kept >= medium ? "medium" : "easy";
  return { difficulty, score: kept, reason };
}
