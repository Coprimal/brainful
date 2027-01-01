// The picks as data: who has a player's own levels and the picks of their days
// gets what the whole list gives.
import { expect, test } from "vitest";
import {
  badgeCounts,
  type PlayerState,
} from "../../src/core/economy/badges.ts";
import {
  type DaySolves,
  picksOf,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../src/core/economy/daily.ts";
import type { LedgerEntry } from "../../src/core/economy/ledger.ts";
import { solveEntries, withSolve } from "../../src/core/economy/solve.ts";
import { dayAt, LEVELS, TYPES, timeOf } from "./frozen-list.ts";

type Id = { id: string } | null;

/** The levels a player solves on day `n` of the list, in order. */
function solvesOf(n: number): string[] {
  const day = dayAt(n);
  const levels: Id[] = [];
  if (n % 5 !== 4) levels.push(puzzleOfDay(LEVELS, day));
  if (n % 7 === 0) levels.push(...trio(LEVELS, day));
  // Day 3 is the day after the first hard levels came out.
  if (n === 3 || n === 40) {
    levels.push(puzzleOfWeek(LEVELS, day), puzzleOfMonth(LEVELS, day));
  }
  levels.push(LEVELS[n]);
  return [...new Set(levels.flatMap((l) => l?.id ?? []))];
}

// Day 1, day 3 and then 38 days in a row.
const DAYS = [1, 3, ...Array.from({ length: 38 }, (_, i) => 20 + i)];

const own = (ids: readonly string[]) =>
  LEVELS.filter((l) => ids.includes(l.id));

test("badges and a solve's rows are the same whether the picks are worked out from the list or handed over with the player's own levels", () => {
  const solves: Record<string, { ms: number; hinted: boolean }> = {};
  const ledger: LedgerEntry[] = [];
  let daySolves: DaySolves = {};
  for (const n of DAYS) {
    const day = dayAt(n);
    for (const [i, id] of solvesOf(n).entries()) {
      const level = LEVELS.find((l) => l.id === id);
      if (!level) throw new Error(`not in the list: ${id}`);
      const hinted = i === 1;
      const solve = { level, at: timeOf(n, 8 + i), hinted };
      const state = { daySolves, ledger, solved: Object.hasOwn(solves, id) };
      const rows = solveEntries(solve, { ...state, levels: LEVELS });
      const handed = {
        ...state,
        levels: own([...Object.values(daySolves).flat(), id]),
      };
      const picks = picksOf(LEVELS, [day]);
      expect(solveEntries(solve, { ...handed, picks })).toEqual(rows);

      if (id === picks[day].daily && !state.solved) {
        const reasons = (of: LedgerEntry[]) => of.map((row) => row.reason);
        expect(reasons(rows)).toContain("daily");
        // Without the day there is no pick, and no guess at one.
        const without = solveEntries(solve, { ...handed, picks: {} });
        expect(reasons(without)).not.toContain("daily");
      }
      ledger.push(...rows);
      solves[id] ??= { ms: 50_000 + 5000 * i, hinted };
      daySolves = withSolve(daySolves, day, id);
    }
  }
  expect(ledger.some((row) => row.reason === "trio")).toBe(true);

  const player: PlayerState = {
    solves,
    daySolves,
    ledger,
    hearts: [],
    shares: 0,
    levels: LEVELS,
    today: dayAt(57),
  };
  const counts = (state: PlayerState) =>
    Object.fromEntries(
      badgeCounts(state, TYPES).map(({ badge, count }) => [badge.id, count]),
    );
  const picks = picksOf(LEVELS, Object.keys(daySolves));
  const all = counts(player);
  const levels = own([
    ...Object.keys(solves),
    ...Object.values(daySolves).flat(),
  ]);
  expect(levels.length).toBeLessThan(LEVELS.length);
  expect(counts({ ...player, levels, picks })).toEqual(all);

  // The case of the first hard levels is there: one week and one month, with a
  // pick on the later day only. Both of its picks count.
  expect(picks[dayAt(1)]).toMatchObject({ week: null, month: null });
  const early = {
    [dayAt(1)]: daySolves[dayAt(1)],
    [dayAt(3)]: daySolves[dayAt(3)],
  };
  expect(counts({ ...player, daySolves: early })).toMatchObject({
    week: 1,
    month: 1,
  });
  expect(all.daily).toBeGreaterThan(20);
  expect(all.trio).toBeGreaterThan(1);
});
