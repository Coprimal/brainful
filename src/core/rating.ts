import type { Difficulty, LocaleText } from "./level.ts";

// Only the estimate of `stroke` has been tested against verdicts (verdicts/);
// the others are guesses. Those verdicts came mostly from looking at a solution,
// so for a level file `pnpm levels:check` only tells. But a level drawn on
// /create (`creatable` types) gets the estimate as its label (publish-level.ts).

/**
 * How hard a board is; `score` goes from 0 (easy) to 100. A type's `rate`
 * answers "unrated" instead when its budget is spent.
 */
export type Rating = {
  difficulty: Difficulty;
  score: number;
  reason: LocaleText;
  /** What goes in the `{places}` of the reason. */
  params?: Readonly<Record<string, number>>;
};

/** `cuts`: the scores where medium and hard begin, each cut included. */
export function rateBy(
  score: number,
  cuts: readonly [medium: number, hard: number],
  reason: LocaleText,
  params?: Rating["params"],
): Rating {
  const kept = Math.min(100, Math.max(0, score));
  const [medium, hard] = cuts;
  const difficulty = kept >= hard ? "hard" : kept >= medium ? "medium" : "easy";
  return { difficulty, score: kept, reason, params };
}
