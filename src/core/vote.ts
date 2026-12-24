import type { Difficulty } from "./level.ts";

export type Vote = "too-hard" | "too-easy";

/** What can be said about a level: nothing is too easy for easy, nor too hard for hard. */
export const VOTES: Readonly<Record<Difficulty, readonly Vote[]>> = {
  easy: ["too-hard"],
  medium: ["too-hard", "too-easy"],
  hard: ["too-easy"],
};

/** The answers to the question after a solve. */
export type Answer = Vote | "about-right";

export const ANSWERS: Readonly<Record<Difficulty, readonly Answer[]>> = {
  easy: ["about-right", "too-hard"],
  medium: ["too-easy", "about-right", "too-hard"],
  hard: ["too-easy", "about-right"],
};

const ENOUGH = 20;

/**
 * What at least half of the asked players say against a level's difficulty,
 * once enough have answered. Only a reason to look at the level.
 */
export function mismatch(
  tooEasy: number,
  aboutRight: number,
  tooHard: number,
): Vote | null {
  const all = tooEasy + aboutRight + tooHard;
  if (all < ENOUGH) return null;
  if (tooHard * 2 >= all) return "too-hard";
  return tooEasy * 2 >= all ? "too-easy" : null;
}
