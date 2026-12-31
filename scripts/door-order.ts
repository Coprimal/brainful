// The order of the doors (src/core/door-order.json), for `pnpm levels:stamp`.
import { random } from "../src/core/economy/daily.ts";
import { typePrice } from "../src/core/economy/rules.ts";
import type { LevelEntry } from "../src/core/level.ts";

type DoorLevel = Pick<LevelEntry, "id" | "type" | "difficulty">;

const EASY_DOORS = 5;
/** Any this many doors in a row have as many types. */
const SPREAD = 10;
const TRIES = 200;

// So far apart that no sum of a lighter rule outweighs a heavier one.
const NOT_EASY = 1e10;
const HARD_AGAIN = 1e5;

/** How badly `level` breaks the rules as the next door; 0 breaks none. */
function broken(doors: readonly (DoorLevel | undefined)[], level: DoorLevel) {
  let score = 0;
  if (doors.length < EASY_DOORS && level.difficulty !== "easy") {
    score += NOT_EASY;
  }
  if (level.difficulty === "hard" && doors.at(-1)?.difficulty === "hard") {
    score += HARD_AGAIN;
  }
  const near = doors.slice(1 - SPREAD).reverse();
  const gap = near.findIndex((door) => door?.type === level.type);
  if (gap >= 0) score += SPREAD - 1 - gap; // closer is worse
  return score;
}

/**
 * The ids to append to `order`: every level without a door, at random but
 * paced. None of a puzzle type that has to be bought and no super hard one: a
 * door is for everyone. No other level is held back: a batch that cannot keep
 * the rules gets the try that breaks them least.
 */
export function nextDoors(
  order: readonly string[],
  levels: readonly DoorLevel[],
): string[] {
  const byId = new Map(levels.map((level) => [level.id, level]));
  const placed = new Set(order);
  const pool = levels
    .filter(
      (level) =>
        !placed.has(level.id) &&
        level.difficulty !== "superhard" &&
        typePrice(level.type) === undefined,
    )
    .sort((a, b) => (a.id < b.id ? -1 : 1));

  let best: string[] = [];
  let least = Number.POSITIVE_INFINITY;
  for (let i = 0; i < TRIES && least > 0; i++) {
    const next = random(`doors:${order.length}:${i}`);
    const doors = order.map((id) => byId.get(id));
    const left = [...pool];
    const added: string[] = [];
    let total = 0;
    while (left.length > 0) {
      const scores = left.map((level) => broken(doors, level));
      const low = Math.min(...scores);
      const fits = left.filter((_, j) => scores[j] === low);
      const level = fits[Math.floor(next() * fits.length)];
      left.splice(left.indexOf(level), 1);
      doors.push(level);
      added.push(level.id);
      total += low;
    }
    if (total < least) {
      least = total;
      best = added;
    }
  }
  return best;
}
