// The picks of the days gone by, pinned. Players solved these levels as the
// daily, weekly and monthly ones, so no change to the catalogue, or to the way
// the server reads it, may ever move them.
//
// A red run is a stop for the owner: find out what moved the pick. Never
// update the snapshot to make this test pass.
//
// One exception: on 2026-12-31, before the site was public, the owner made
// `d-h01` super hard. That took it out of the pool and moved two picks of
// 2026-12-26 (the daily one and the trio's hard one).
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { readLevelFiles } from "../../scripts/level-files.ts";
import { addDays } from "../../src/core/day.ts";
import {
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../src/core/economy/daily.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

const FIRST = "2026-12-20"; // the first levels were added
const LAST = "2026-12-27"; // later days are still open to new levels

test("the picks of the days gone by never change", () => {
  // Stamped levels only: one without a day is not published yet.
  const levels = readLevelFiles(ROOT).flatMap(({ file }) =>
    file.added === undefined ? [] : [{ ...file, added: file.added }],
  );
  const picks: Record<string, object> = {};
  // Every day, not only the starts of weeks and months: in the first weeks
  // those two picks also depend on the day asked for.
  for (let day = FIRST; day <= LAST; day = addDays(day, 1)) {
    const daily = puzzleOfDay(levels, day)?.id;
    const three = trio(levels, day).map((l) => l.id);
    const week = puzzleOfWeek(levels, day)?.id;
    const month = puzzleOfMonth(levels, day)?.id;
    // So that a snapshot can never pin a missing pick.
    expect([daily, ...three, week, month], day).toEqual(
      Array(6).fill(expect.any(String)),
    );
    picks[day] = { daily, trio: three, week, month };
  }
  expect(picks).toMatchSnapshot();
});
