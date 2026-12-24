import type { Difficulty } from "./level.ts";

export type Vote = "too-hard" | "too-easy";

/** What can be said about a level: nothing is too easy for easy, nor too hard for hard. */
export const VOTES: Readonly<Record<Difficulty, readonly Vote[]>> = {
  easy: ["too-hard"],
  medium: ["too-hard", "too-easy"],
  hard: ["too-easy"],
};
