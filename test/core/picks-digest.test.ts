// The four picks of every day of two years over a frozen list, as one digest.
// Players solved the picks of the days gone by, so a faster way to work them
// out must give the same ones, day for day.
//
// A red run is a stop for the owner: find out what moved a pick. Never update
// the constant to make this test pass.
//
// Not covered: a type that has to be bought is never picked either, but no
// such type can be in this list while `TYPE_PRICES` is empty.
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import {
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../src/core/economy/daily.ts";
import { dayAt, type FrozenLevel, LEVELS } from "./frozen-list.ts";

const DIGEST =
  "84f39c159dd5bd0bdbe36f68ca473f61c0ca75123ad5c9d1f9bf243d5adcaa3d";

const DAYS = 731; // 2027-01-13 to 2029-01-12, with a 29 February

// From day 0 on: in the first weeks the picks come from the first batch, and
// some are missing (null), for there is no hard level yet.
const picksOf = (levels: readonly FrozenLevel[]) =>
  Array.from({ length: DAYS }, (_, n) => {
    const day = dayAt(n);
    return {
      day,
      daily: puzzleOfDay(levels, day),
      trio: trio(levels, day),
      week: puzzleOfWeek(levels, day),
      month: puzzleOfMonth(levels, day),
    };
  });

const digest = (picks: ReturnType<typeof picksOf>): string =>
  createHash("sha256")
    .update(
      JSON.stringify(
        picks.map(({ day, daily, trio, week, month }) => [
          day,
          daily?.id ?? null,
          trio.map((l) => l.id),
          week?.id ?? null,
          month?.id ?? null,
        ]),
      ),
    )
    .digest("hex");

test("the picks of every day stay the same for the same list", () => {
  const picks = picksOf(LEVELS);
  const picked = picks.flatMap((p) => [p.daily, ...p.trio, p.week, p.month]);
  expect(picked.filter((l) => l?.difficulty === "superhard")).toEqual([]);
  expect(digest(picks)).toBe(DIGEST);
});

test("the digest tells when one level came out on another day", () => {
  const moved = LEVELS.map((l) =>
    l.id === "gen-frozen-cat-0001" ? { ...l, added: dayAt(400) } : l,
  );
  expect(digest(picksOf(moved))).not.toBe(DIGEST);
});
