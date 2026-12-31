import { expect, test } from "vitest";
import {
  addDays,
  isDay,
  monthStart,
  utcDay,
  weekStart,
} from "../../src/core/day.ts";
import {
  lookOfDay,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  randomUnsolved,
  trio,
  trioComplete,
} from "../../src/core/economy/daily.ts";
import type { Difficulty, LevelEntry } from "../../src/core/level.ts";

const level = (
  id: string,
  type: string,
  difficulty: Difficulty,
  added: string,
): LevelEntry => ({ id, type, no: 1, difficulty, added });

/** Four types with three levels of each difficulty, all added on `added`. */
const batch = (added: string, prefix = "a"): LevelEntry[] =>
  ["gems", "maze", "trail", "blocks"].flatMap((type) =>
    (["easy", "medium", "hard"] as const).flatMap((d) =>
      [1, 2, 3].map((n) =>
        level(`${prefix}-${type}-${d}-${n}`, type, d, added),
      ),
    ),
  );

const days = (from: string, n: number) =>
  Array.from({ length: n }, (_, i) => addDays(from, i));

test("days are UTC; weeks start on Monday", () => {
  expect(utcDay(Date.UTC(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  expect(weekStart("2026-12-21")).toBe("2026-12-21"); // a Monday
  expect(weekStart("2026-12-20")).toBe("2026-12-14"); // a Sunday
  expect(weekStart("2027-01-01")).toBe("2026-12-28");
  expect(monthStart("2026-12-21")).toBe("2026-12-01");
});

test("isDay takes real days only", () => {
  for (const day of ["2026-12-21", "2028-02-29"]) expect(isDay(day)).toBe(true);
  for (const s of ["", "2026-02-31", "2026-13-01", "2026-3-1", "2026-03-01a"]) {
    expect(isDay(s)).toBe(false);
  }
});

test("levels added on the day or later never change its picks", () => {
  const old = batch("2026-01-01");
  for (const day of days("2026-03-01", 60)) {
    const grown = [...batch(day, "b"), ...old, ...batch(addDays(day, 1), "c")];
    expect(puzzleOfDay(grown, day)).toEqual(puzzleOfDay(old, day));
    expect(trio(grown, day)).toEqual(trio(old, day));
  }
});

/** Every pick of the day. */
const picksOf = (levels: readonly LevelEntry[], day: string) => [
  puzzleOfDay(levels, day),
  ...trio(levels, day),
  puzzleOfWeek(levels, day),
  puzzleOfMonth(levels, day),
];

/** As old as the batch and of its types, three super hard levels of each. */
const superhard = (added: string): LevelEntry[] =>
  ["gems", "maze", "trail", "blocks"].flatMap((type) =>
    [1, 2, 3].map((n) =>
      level(`a-${type}-superhard-${n}`, type, "superhard", added),
    ),
  );

test("no pick is ever a super hard level", () => {
  const levels = [...batch("2026-01-01"), ...superhard("2026-01-01")];
  for (const day of days("2026-03-01", 60)) {
    const picks = picksOf(levels, day);
    expect(picks).toHaveLength(6);
    for (const picked of picks) {
      expect(picked, day).not.toBeNull();
      expect(picked?.difficulty, day).not.toBe("superhard");
    }
  }
});

test("super hard levels in the list never move a pick", () => {
  const without = batch("2026-01-01");
  const all = [...without, ...superhard("2026-01-01")];
  for (const day of days("2026-03-01", 60)) {
    expect(picksOf(all, day), day).toEqual(picksOf(without, day));
  }
});

test("the picks do not depend on the order of the list", () => {
  const levels = batch("2026-01-01");
  const reversed = [...levels].reverse();
  for (const day of days("2026-03-01", 30)) {
    expect(puzzleOfDay(reversed, day)).toEqual(puzzleOfDay(levels, day));
    expect(trio(reversed, day)).toEqual(trio(levels, day));
  }
});

test("the Puzzle of the Day varies", () => {
  const levels = batch("2026-01-01");
  const ids = days("2026-03-01", 60).map((d) => puzzleOfDay(levels, d)?.id);
  expect(new Set(ids).size).toBeGreaterThan(20);
});

test("the day's look: all seven in a week, never the same two days in a row", () => {
  const looks = days("2026-03-02", 7 * 200).map(lookOfDay); // from a Monday
  for (let i = 0; i < looks.length; i += 7) {
    expect(looks.slice(i, i + 7).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  }
  expect(looks.some((look, i) => look === looks[i - 1])).toBe(false);
  // Random: a weekday does not keep its look.
  expect(new Set(looks.filter((_, i) => i % 7 === 0)).size).toBe(7);
});

test("one hard level per week and per month, whatever is added meanwhile", () => {
  const old = batch("2026-01-01");
  const week = puzzleOfWeek(old, "2026-03-02");
  const month = puzzleOfMonth(old, "2026-03-01");
  expect(week?.difficulty).toBe("hard");
  expect(month?.difficulty).toBe("hard");
  for (const day of days("2026-03-02", 7)) {
    expect(puzzleOfWeek([...old, ...batch("2026-03-04", "b")], day)).toEqual(
      week,
    );
  }
  for (const day of days("2026-03-01", 31)) {
    expect(puzzleOfMonth([...old, ...batch("2026-03-15", "b")], day)).toEqual(
      month,
    );
  }
});

test("before any level is old enough, the first batch is used", () => {
  const first = batch("2026-03-04"); // a Wednesday
  const grown = [...first, ...batch("2026-03-05", "b")];
  expect(puzzleOfDay(first, "2026-03-04")).not.toBeNull();
  for (const day of days("2026-03-04", 5)) {
    const week = puzzleOfWeek(grown, day);
    expect(week?.added).toBe("2026-03-04");
    expect(week).toEqual(puzzleOfWeek(first, "2026-03-04"));
    expect(puzzleOfMonth(grown, day)?.added).toBe("2026-03-04");
  }
});

test("no level yet: no pick", () => {
  const later = batch("2026-03-04");
  for (const levels of [[], later]) {
    expect(puzzleOfDay(levels, "2026-03-03")).toBeNull();
    expect(puzzleOfWeek(levels, "2026-03-03")).toBeNull();
    expect(puzzleOfMonth(levels, "2026-03-03")).toBeNull();
    expect(trio(levels, "2026-03-03")).toEqual([]);
  }
});

test("the trio is easy, medium and hard, of three types", () => {
  const levels = batch("2026-01-01");
  for (const day of days("2026-03-01", 60)) {
    const three = trio(levels, day);
    expect(three.map((l) => l.difficulty)).toEqual(["easy", "medium", "hard"]);
    expect(new Set(three.map((l) => l.type)).size).toBe(3);
  }
});

test("the trio finds three types even when only one choice has them", () => {
  const levels = [
    level("e-gems", "gems", "easy", "2026-01-01"),
    level("e-maze", "maze", "easy", "2026-01-01"),
    level("e-trail", "trail", "easy", "2026-01-01"),
    level("m-gems", "gems", "medium", "2026-01-01"),
    level("m-maze", "maze", "medium", "2026-01-01"),
    level("h-gems", "gems", "hard", "2026-01-01"),
  ];
  for (const day of days("2026-03-01", 30)) {
    expect(trio(levels, day).map((l) => l.id)).toEqual([
      "e-trail",
      "m-maze",
      "h-gems",
    ]);
  }
});

test("the trio repeats a type only when it has to", () => {
  const gems = batch("2026-01-01").filter((l) => l.type === "gems");
  expect(trio(gems, "2026-03-01")).toHaveLength(3);
  expect(
    trio(
      gems.filter((l) => l.difficulty !== "hard"),
      "2026-03-01",
    ),
  ).toHaveLength(2);
});

test("the trio is complete when all three are solved on its day", () => {
  const levels = batch("2026-01-01");
  const day = "2026-03-01";
  const ids = trio(levels, day).map((l) => l.id);
  expect(trioComplete({ [day]: [...ids, "x"] }, levels, day)).toBe(true);
  expect(trioComplete({ [day]: [...ids.slice(1), "x"] }, levels, day)).toBe(
    false,
  );
  expect(trioComplete({ "2026-03-02": ids }, levels, day)).toBe(false);
});

test("a random level is an unsolved one of the asked difficulty", () => {
  const levels = batch("2026-01-01");
  const solved = new Set(levels.slice(1).map((l) => l.id));
  expect(randomUnsolved(levels, solved, "s")).toBe(levels[0]);
  expect(randomUnsolved(levels, solved, "s", "hard")).toBeNull();
  for (const seed of ["a", "b", "c", "d"]) {
    const got = randomUnsolved(levels, new Set(), seed, "medium");
    expect(got?.difficulty).toBe("medium");
  }
});
