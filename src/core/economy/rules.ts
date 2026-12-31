import type { Difficulty } from "../level.ts";

// Every star price and bonus of the game, and nothing else.

/** The first solve of a level. */
export const SOLVE_STARS: Readonly<Record<Difficulty, number>> = {
  easy: 1,
  medium: 2,
  hard: 3,
  superhard: 5,
};
/** Added to a first solve that took no hint. */
export const NO_HINT_STARS = 1;
/** A first solve of the Puzzle of the Day earns all of the above this often. */
export const DAILY_FACTOR = 2;
export const TRIO_STARS = 3;
/**
 * Streak length in days -> stars, once ever each. Each one has a badge too, so
 * none is ever taken out.
 */
export const STREAK_STARS: Readonly<Record<number, number>> = {
  3: 5,
  5: 8,
  7: 10,
  10: 15,
  14: 20,
  21: 30,
  30: 40,
  60: 60,
  100: 100,
  200: 150,
  365: 300,
};
export const STREAK_GOALS = Object.keys(STREAK_STARS).map(Number);

export const HINT_PRICE = 1;
export const FREEZE_PRICE = 5;
export const ARCHIVE_PRICE = 10;
export const THEME_PRICE = 8;
/** A new puzzle type: dear, some 17 medium levels solved without a hint. */
export const TYPE_PRICE = 50;
/** One extension of TIME_BONUS_MS on a timed level. */
export const TIME_PRICE = 1;

export const TIME_BONUS_MS = 30_000;
/** Freezes a player can hold at once. */
export const MAX_FREEZES = 2;
/** The board themes on sale: the `data-board-theme` values in themes.css. */
export const THEMES = ["mint", "peach", "lilac"] as const;
export type Theme = (typeof THEMES)[number];
/**
 * The puzzle types on sale, each with its price: `name: TYPE_PRICE`. Every type
 * after the first 67 goes in here, in the same change as its registry line; a
 * test fails without it. Never taken out: the past daily picks skip them.
 */
export const TYPE_PRICES: Record<string, number> = {};
export const typePrice = (type: string): number | undefined =>
  Object.hasOwn(TYPE_PRICES, type) ? TYPE_PRICES[type] : undefined;
