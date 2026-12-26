import { DIRS } from "../room.ts";
import {
  isFree,
  placesOn,
  type Run,
  run,
  type Springs,
  type Yard,
} from "./bounce-sim.ts";

// All ways to set up a Bounce level. A spring matters only on a cell the ball
// lands on, so few of the many settings are worth a try: it is exact.

/** Most settings to try; the largest boards take a few thousand. */
export const BUDGET = 60_000;

export type Win = { springs: Springs; run: Run };

/**
 * Every setting of exactly `count` springs, all of them on the ball's way, that
 * wins; `tried`: how many there are. Null when the budget is spent.
 */
export function winsWith(
  yard: Yard,
  count: number,
  budget = BUDGET,
): { wins: Win[]; tried: number } | null {
  const wins: Win[] = [];
  let runs = 0;
  let tried = 0;
  /** `past`: cells whose settings have all been tried without this one. */
  const go = (springs: Springs, past: ReadonlySet<number>): boolean => {
    if (++runs > budget) return false;
    const r = run(yard, springs);
    if (springs.size === count) {
      tried++;
      if (r.end === "in") wins.push({ springs, run: r });
      return true;
    }
    const done = new Set(past);
    for (const cell of placesOn(yard, r)) {
      if (springs.has(cell) || done.has(cell)) continue;
      for (const dir of DIRS)
        if (!go(new Map([...springs, [cell, dir]]), done)) return false;
      done.add(cell);
    }
    return true;
  };
  return go(new Map(), new Set()) ? { wins, tried } : null;
}

/** The settings with the fewest springs that win; [] when none does or it is not known. */
export function fewest(yard: Yard, budget = BUDGET): Win[] {
  for (let count = 0; count <= yard.springs; count++) {
    const found = winsWith(yard, count, budget);
    if (!found) return [];
    if (found.wins.length > 0) return found.wins;
  }
  return [];
}

/** The placed springs that `win` has too. */
export const shared = (win: Springs, springs: Springs): number =>
  [...springs].filter(([cell, dir]) => win.get(cell) === dir).length;

/** Whether these springs may stand like that. */
export const isLegal = (yard: Yard, springs: Springs): boolean =>
  springs.size <= yard.springs &&
  [...springs.keys()].every((cell) => isFree(yard, cell));
