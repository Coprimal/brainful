// What badges, ledger rows and fits come to, over frozen levels and players:
// a faster way to work them out must give exactly this.
//
// A red run is a stop for the owner: find out what changed. Never update the
// snapshot to make this test pass. Only a change of the game itself (a new
// badge, another price) may change it, and then only in the lines it is about.
//
// The players solve picks, which the pick functions give here:
// picks-digest.test.ts pins those for the same list and the same days.
import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import {
  badgeCounts,
  type PlayerState,
} from "../../src/core/economy/badges.ts";
import {
  type DaySolves,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "../../src/core/economy/daily.ts";
import { byLatest } from "../../src/core/economy/latest.ts";
import {
  archiveSpend,
  freezeSpend,
  type LedgerEntry,
  themeSpend,
} from "../../src/core/economy/ledger.ts";
import { solveEntries, withSolve } from "../../src/core/economy/solve.ts";
import { fitLevels } from "../../src/core/skill.ts";
import { dayAt, LEVELS, seeded, TYPES, timeOf } from "./frozen-list.ts";

type Solve = {
  id: string;
  at: number;
  ms: number;
  hinted: boolean;
  dailyDay?: string;
};
type Player = PlayerState & {
  solves: Record<string, { at: number; ms: number; hinted: boolean }>;
};

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** The solves of a player who plays on these days of the list. */
function script(seed: number, days: readonly number[]): Solve[] {
  const next = seeded(seed);
  const any = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const done = new Set<string>();
  const solves: Solve[] = [];
  for (const n of days) {
    const day = dayAt(n);
    let at = timeOf(n, 8);
    const solve = (level: { id: string } | null | undefined, past?: string) => {
      if (!level) return;
      const ms = 10_000 + Math.floor(next() * 200_000);
      const hinted = next() < 0.25;
      solves.push({ id: level.id, at, ms, hinted, dailyDay: past });
      done.add(level.id);
      at += 300_000;
    };
    const open = LEVELS.filter((l) => l.added <= day);
    const unsolved = open.filter((l) => !done.has(l.id));

    if (next() < 0.6) solve(puzzleOfDay(LEVELS, day));
    if (next() < 0.35) for (const level of trio(LEVELS, day)) solve(level);
    if (next() < 0.15) solve(puzzleOfWeek(LEVELS, day));
    if (next() < 0.1) solve(puzzleOfMonth(LEVELS, day));
    if (next() < 0.1) solve(any(open.filter((l) => l.timeLimit === undefined)));
    solve(any(next() < 0.5 && unsolved.length > 0 ? unsolved : open));
    if (next() < 0.3) {
      // From the archive: a puzzle of the last month not solved yet, now and
      // then a level with a day it was not the puzzle of.
      const past = range(Math.max(0, n - 30), n - 1)
        .map((m) => ({ day: dayAt(m), level: puzzleOfDay(LEVELS, dayAt(m)) }))
        .filter(({ level }) => level && !done.has(level.id));
      const old = any(past);
      if (old) solve(next() < 0.7 ? old.level : any(unsolved), old.day);
    }
  }
  return solves;
}

/** Plays the solves one after the other, as the server takes them in. */
function play(
  solves: readonly Solve[],
  spends: readonly LedgerEntry[],
  more: Pick<PlayerState, "hearts" | "shares">,
): { player: Player; log: string[] } {
  const first: Player["solves"] = {};
  const ledger = [...spends];
  let daySolves: DaySolves = {};
  let today = dayAt(0);
  const log: string[] = [];
  for (const { id, at, ms, hinted, dailyDay } of solves) {
    const level = LEVELS.find((l) => l.id === id);
    if (!level) throw new Error(`not in the list: ${id}`);
    today = new Date(at).toISOString().slice(0, 10);
    const solved = Object.hasOwn(first, id);
    const rows = solveEntries(
      { level, at, hinted, dailyDay },
      { levels: LEVELS, daySolves, ledger, solved },
    );
    log.push(
      `${today} ${id}${hinted ? " hinted" : ""}${solved ? " again" : ""}${
        dailyDay ? ` archive ${dailyDay}` : ""
      }`,
      // Every field, whatever the order the code writes them in.
      ...rows.map((row) =>
        Object.entries(row)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([key, value]) => `${key}=${value}`)
          .join(" "),
      ),
    );
    ledger.push(...rows);
    daySolves = withSolve(daySolves, today, id);
    first[id] ??= { at, ms, hinted };
  }
  const player = { solves: first, daySolves, ledger, levels: LEVELS, today };
  return { player: { ...player, ...more }, log };
}

const ids = (n: number) => LEVELS.slice(0, n).map((l) => l.id);

// All five levels of day 0, whose trio has no hard one: so no trio is complete.
const newcomer = play(
  ids(5).map((id, i) => ({ id, at: timeOf(0, 9 + i), ms: 50_000, hinted: !i })),
  [],
  { hearts: [], shares: 0 },
).player;

// Two months with gaps, and trio days among them. Day 28 is missed, and the
// freeze covers it.
const regular = play(
  script(1, [
    ...range(0, 11),
    ...range(20, 27),
    ...range(29, 42),
    ...range(90, 104),
    ...range(110, 130),
  ]).slice(0, 200),
  [
    freezeSpend(1, timeOf(21, 7)),
    archiveSpend(timeOf(3, 7)),
    themeSpend("mint", timeOf(30, 7)),
  ],
  { hearts: ids(6), shares: 5 },
);

// 365 days in a row, a 29 February among them.
const yearly = play(
  script(2, range(366, 730)),
  [
    archiveSpend(timeOf(366, 7)),
    themeSpend("mint", timeOf(380, 7)),
    themeSpend("peach", timeOf(400, 7)),
    themeSpend("lilac", timeOf(500, 7)),
  ],
  { hearts: ids(50), shares: 20 },
).player;

// What a database can hold beside plain solves: doors (the fourth is not
// open), a level that is gone, a day that is none, one without solves, and the
// same level twice on a day. The last two solves are at a minute's two sides.
const odd: Player = {
  solves: Object.fromEntries(
    ["door-1", "door-2", "door-3", "door-5", "gone-e01", "a-e01", "b-h01"].map(
      (id, i) => [id, { at: timeOf(7, i), ms: 60_005 - i, hinted: i > 5 }],
    ),
  ),
  daySolves: {
    [dayAt(7)]: ["door-1", "door-1", "door-2", "door-3", "door-5", "gone-e01"],
    [dayAt(8)]: ["a-e01", "b-h01"],
    [dayAt(9)]: [],
    "2027-02-31": ["a-e01"],
  },
  ledger: [],
  hearts: ["gone-e01"],
  shares: 0,
  levels: LEVELS,
  today: dayAt(10),
};

/** One line per badge, with the count of each of the four players. */
function badgeTable(): string[] {
  const players = [newcomer, regular.player, yearly, odd];
  const [first, ...others] = players.map((p) => badgeCounts(p, TYPES));
  return first.map(({ badge, count }, i) => {
    const counts = [count, ...others.map((rows) => rows[i].count)];
    return `${badge.id} (${badge.goal}): ${counts.join(" ")}`;
  });
}

function latest(): string[] {
  const earned = badgeCounts(regular.player, TYPES).flatMap(
    ({ badge, count }) => (count >= badge.goal ? [badge] : []),
  );
  return byLatest(regular.player, earned).map(({ badge, at }) =>
    at === undefined
      ? `${badge.id} undated`
      : `${badge.id} ${new Date(at).toISOString()}`,
  );
}

function fits(): string[] {
  const next = seeded(3);
  // Each type has its own solve rate. The first has no plays at all, nor has
  // about every fourth level; some have more solves than starts.
  const counts = LEVELS.flatMap(({ id, type }) => {
    const rate = TYPES.indexOf(type) / 8;
    const starts = Math.floor(next() * 40);
    const solves = Math.floor(starts * (rate + next() * 0.3));
    return rate === 0 || next() < 0.25 ? [] : [{ id, starts, solves }];
  });
  const found = fitLevels(LEVELS, [
    ...counts,
    { id: "gone-e01", starts: 500, solves: 1 },
  ]);
  // Rounded as the server rounds them: another CPU differs in the last digits.
  return [...found].map(
    ([id, { d, n }]) => `${id} ${Math.round(d * 1000) / 1000} ${n}`,
  );
}

test("badge counts, a solve's ledger rows and fits stay equal", () => {
  // Without its file the snapshot would be written anew, and pass.
  const snapshot = "__snapshots__/scale-equal.test.ts.snap";
  expect(existsSync(new URL(snapshot, import.meta.url))).toBe(true);
  expect({
    badges: badgeTable(),
    fits: fits(),
    latest: latest(),
    solves: regular.log,
  }).toMatchSnapshot();
});
