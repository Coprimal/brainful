import { expect, test } from "vitest";
import { addDays } from "../../src/core/day.ts";
import {
  badgeCounts,
  badges,
  earnedBadges,
  type PlayerState,
} from "../../src/core/economy/badges.ts";
import { puzzleOfDay, trio } from "../../src/core/economy/daily.ts";
import { byLatest } from "../../src/core/economy/latest.ts";
import {
  archiveSpend,
  balance,
  canSpend,
  dailyEarn,
  freezeSpend,
  hintSpend,
  type LedgerEntry,
  mergeImported,
  solveEarn,
  themeSpend,
  timeSpend,
} from "../../src/core/economy/ledger.ts";
import { STREAK_GOALS, STREAK_STARS } from "../../src/core/economy/rules.ts";
import { solveEntries, withSolve } from "../../src/core/economy/solve.ts";
import { earnFor } from "../../src/core/economy/stars.ts";
import { streakOf } from "../../src/core/economy/streak.ts";
import type { LevelEntry } from "../../src/core/level.ts";

const T = Date.UTC(2026, 2, 10, 12); // 2026-03-10
const TODAY = "2026-03-10";
const DAY_MS = 86_400_000;

const LEVELS: LevelEntry[] = ["gems", "maze", "trail", "blocks"].flatMap(
  (type) =>
    (["easy", "medium", "hard"] as const).map((difficulty) => ({
      id: `${type}-${difficulty}`,
      type,
      no: 1,
      difficulty,
      added: "2026-01-01",
      ...(difficulty === "hard" ? { timeLimit: 60 } : {}),
    })),
);
const run = (from: string, n: number) =>
  Array.from({ length: n }, (_, i) => addDays(from, i));

// --- stars ---------------------------------------------------------------

test("stars: difficulty, a bonus without hints, double for the daily", () => {
  const solve = { hinted: true, isDaily: false, firstSolve: true };
  expect(earnFor({ ...solve, difficulty: "easy" }).solve).toBe(1);
  expect(earnFor({ ...solve, difficulty: "medium" }).solve).toBe(2);
  expect(earnFor({ ...solve, difficulty: "hard" }).solve).toBe(3);
  expect(earnFor({ ...solve, difficulty: "superhard" }).solve).toBe(5);
  expect(
    earnFor({
      difficulty: "hard",
      hinted: false,
      isDaily: true,
      firstSolve: true,
    }),
  ).toEqual({ solve: 4, daily: 4 });
  expect(
    earnFor({
      difficulty: "hard",
      hinted: false,
      isDaily: true,
      firstSolve: false,
    }),
  ).toEqual({ solve: 0, daily: 0 });
});

// --- streak --------------------------------------------------------------

test("streak: days in a row, today not solved yet is only at risk", () => {
  const days = run("2026-03-07", 3);
  expect(streakOf([...days, TODAY], [], TODAY)).toMatchObject({
    current: 4,
    best: 4,
    atRisk: false,
  });
  expect(streakOf(days, [], TODAY)).toMatchObject({
    current: 3,
    best: 3,
    atRisk: true,
  });
  expect(streakOf(days, [], "2026-03-11")).toMatchObject({
    current: 0,
    best: 3,
    atRisk: false,
  });
  expect(streakOf([], [], TODAY)).toMatchObject({ current: 0, atRisk: false });
});

test("streak: a freeze bought before a gap covers it; none breaks it", () => {
  const days = ["2026-03-06", "2026-03-07", "2026-03-09", TODAY]; // no 8th
  expect(streakOf(days, [], TODAY).current).toBe(2);
  expect(streakOf(days, ["2026-03-07"], TODAY)).toMatchObject({
    current: 4,
    frozenDays: ["2026-03-08"],
    freezes: 0,
  });
  // Bought on the missed day itself, or after it: too late.
  for (const late of ["2026-03-08", "2026-03-09"]) {
    expect(streakOf(days, [late], TODAY)).toMatchObject({
      current: 2,
      frozenDays: [],
      freezes: 1,
    });
  }
});

test("streak: two freezes cover two days, never three", () => {
  const bought = ["2026-03-05", "2026-03-05", "2026-03-05"];
  expect(streakOf(["2026-03-05", "2026-03-08"], bought, "2026-03-08")).toEqual({
    current: 2,
    best: 2,
    frozenDays: ["2026-03-06", "2026-03-07"],
    freezes: 0,
    atRisk: false,
  });
  expect(
    streakOf(["2026-03-05", "2026-03-09"], bought, "2026-03-09").current,
  ).toBe(1);
});

test("streak: a freeze is not used up while there is no streak", () => {
  expect(streakOf(["2026-03-09"], ["2026-03-01"], TODAY).freezes).toBe(1);
  expect(streakOf([], [TODAY], TODAY).freezes).toBe(1);
});

test("streak: solves dated after today do not count", () => {
  expect(streakOf([TODAY, "2026-03-11"], [], TODAY).best).toBe(1);
});

test("streak: bad day keys are ignored, a far gap is skipped", () => {
  const days = ["", "x", "2026-02-31", "0001-01-01", "2026-03-09", TODAY];
  const started = performance.now();
  expect(streakOf(days, ["2026-03-01"], TODAY)).toEqual({
    current: 2,
    best: 2,
    frozenDays: [],
    freezes: 1,
    atRisk: false,
  });
  expect(performance.now() - started).toBeLessThan(50);
});

// --- what a solve writes ---------------------------------------------------

/** Solves in turn, as the guest store does. */
function player() {
  let ledger: LedgerEntry[] = [];
  let daySolves: PlayerState["daySolves"] = {};
  const solved = new Set<string>();
  return {
    ledger: () => ledger,
    spend: (e: LedgerEntry) => {
      ledger = [...ledger, e];
    },
    solve(level: LevelEntry, at: number, extra = {}) {
      const rows = solveEntries(
        { level, at, hinted: false, ...extra },
        { levels: LEVELS, daySolves, ledger, solved: solved.has(level.id) },
      );
      ledger = [...ledger, ...rows];
      solved.add(level.id);
      daySolves = withSolve(
        daySolves,
        new Date(at).toISOString().slice(0, 10),
        level.id,
      );
      return rows.map((e) => e.id);
    },
  };
}

const plain = (day: string) => {
  const daily = puzzleOfDay(LEVELS, day)?.id;
  const three = trio(LEVELS, day).map((l) => l.id);
  return LEVELS.filter((l) => l.id !== daily && !three.includes(l.id));
};

test("a level earns once", () => {
  const p = player();
  const [level] = plain(TODAY);
  expect(p.solve(level, T)).toEqual([`earn:${level.id}`]);
  const before = balance(p.ledger());
  expect(p.solve(level, T + 1)).toEqual([]);
  expect(p.solve(level, T + DAY_MS)).toEqual([]);
  expect(balance(p.ledger())).toBe(before);
});

test("the Puzzle of the Day doubles the stars, also from the archive", () => {
  const daily = puzzleOfDay(LEVELS, TODAY);
  if (!daily) throw new Error("no daily");
  const p = player();
  expect(p.solve(daily, T)).toContain(`daily:${daily.id}:${TODAY}`);
  const [solve, extra] = p.ledger();
  expect(extra.amount).toBe(solve.amount);

  // Another day on which it is not the daily.
  const later = run("2026-03-11", 30).find(
    (d) => puzzleOfDay(LEVELS, d)?.id !== daily.id,
  );
  const at = Date.parse(`${later}T12:00:00Z`);
  const id = `daily:${daily.id}:${TODAY}`;
  expect(player().solve(daily, at)).not.toContain(id);
  expect(player().solve(daily, at, { dailyDay: TODAY })).toContain(id);
  // A day it was not the puzzle of, or one to come, gives nothing.
  const [other] = plain(TODAY);
  expect(player().solve(other, T, { dailyDay: TODAY })).toEqual([
    `earn:${other.id}`,
  ]);
  const future = run("2026-03-11", 60).find(
    (d) => puzzleOfDay(LEVELS, d)?.id === other.id,
  );
  expect(player().solve(other, T, { dailyDay: future })).toEqual([
    `earn:${other.id}`,
  ]);
});

test("a made-up day cannot turn a level into the daily", () => {
  const [level] = plain(TODAY);
  const forged = Array.from({ length: 500 }, (_, i) => `2026-03-01~${i}`).find(
    (d) => puzzleOfDay(LEVELS, d)?.id === level.id,
  );
  expect(forged).toBeDefined();
  expect(player().solve(level, T, { dailyDay: forged })).toEqual([
    `earn:${level.id}`,
  ]);
});

test("the trio pays once, when its third level is solved", () => {
  const p = player();
  const [a, b, c] = trio(LEVELS, TODAY);
  const id = `trio:${TODAY}`;
  expect(p.solve(a, T)).not.toContain(id);
  expect(p.solve(b, T + 1)).not.toContain(id);
  expect(p.solve(c, T + 2)).toContain(id);
  expect(p.solve(c, T + 3)).toEqual([]);
});

test("streak bonuses pay once ever, practice solves count", () => {
  const p = player();
  const [level] = plain(TODAY);
  const paid = Array.from({ length: 20 }, (_, i) =>
    // Nine days in a row, a gap, then ten more.
    i === 9 ? [] : p.solve(level, T + i * DAY_MS),
  );
  expect(paid[2]).toContain("streak:3");
  expect(paid[6]).toContain("streak:7");
  expect(paid.flat().filter((id) => id.startsWith("streak:"))).toEqual([
    "streak:3",
    "streak:5",
    "streak:7",
    "streak:10",
  ]);
});

test("streak bonuses also pay for a streak that ended unpaid", () => {
  const [level] = plain(TODAY);
  const rows = solveEntries(
    { level, at: T, hinted: false },
    {
      levels: LEVELS,
      daySolves: Object.fromEntries(
        run("2026-02-01", 5).map((d) => [d, [level.id]]),
      ),
      ledger: [],
      solved: true,
    },
  );
  expect(rows.map((e) => e.id)).toEqual(["streak:3", "streak:5"]);
});

test("every streak bonus has its badge, and a longer one pays more", () => {
  const ids = badges(TYPES).map((b) => b.id);
  for (const days of STREAK_GOALS) expect(ids).toContain(`streak-${days}`);
  const stars = STREAK_GOALS.map((days) => STREAK_STARS[days]);
  expect(stars).toEqual([...new Set(stars)].sort((a, b) => a - b));
});

// --- importing a guest's spends --------------------------------------------

const SERVER = [
  solveEarn("gems-hard", 4, T),
  dailyEarn("gems-hard", TODAY, 4, T),
];

test("balance and canSpend", () => {
  const ledger = [...SERVER, freezeSpend(1, T)];
  expect(balance(ledger)).toBe(3);
  expect(canSpend(ledger, 3)).toBe(true);
  expect(canSpend(ledger, 4)).toBe(false);
});

test("import: valid spends are added, a retry adds nothing", () => {
  const spends = [
    hintSpend("maze-easy", 1, T + 1),
    freezeSpend(1, T + 2),
    timeSpend("a1B2-c3", 1, T + 3),
  ];
  const first = mergeImported(SERVER, [...spends, spends[0]]);
  expect(first.added).toEqual(spends);
  const again = mergeImported([...SERVER, ...first.added], spends);
  expect(again.added).toEqual([]);
  expect(again.paid).toEqual(first.paid);
  expect(first.paid).toEqual(spends.map((e) => e.id));
});

test("import: earns are never credited", () => {
  const forged = [
    SERVER[0],
    solveEarn("maze-hard", 4, T),
    { ...solveEarn("maze-hard", 4, T), kind: "spend" },
  ];
  expect(mergeImported(SERVER, forged)).toEqual({ added: [], paid: [] });
});

test("import: a spend over the balance is dropped, in time order", () => {
  const theme = themeSpend("mint", T + 1); // 8, all there is
  const hint = hintSpend("maze-easy", 1, T + 2);
  expect(mergeImported(SERVER, [hint, theme]).paid).toEqual([theme.id]);
  // One too dear does not block a cheaper one after it.
  const archive = archiveSpend(T);
  expect(mergeImported(SERVER, [archive, hint]).paid).toEqual([hint.id]);
});

test("import: forged rows are dropped", () => {
  const hint = hintSpend("maze-easy", 1, T);
  const forged: unknown[] = [
    { ...hint, amount: -100 },
    { ...hint, amount: 0 },
    { ...themeSpend("mint", T), amount: 1 },
    { ...hint, at: -1 },
    { ...hint, at: 1.5 },
    { ...hint, at: Number.MAX_SAFE_INTEGER },
    { ...hint, at: String(T) },
    { ...hint, id: "hint:maze-easy" },
    { ...hint, id: "hint:maze-easy:0" },
    { ...hint, id: "hint:maze-easy:01" },
    { ...hint, id: "hint:maze-easy:1:1" },
    { ...hint, id: "hint:Bad Id:1" },
    { ...hint, id: "other" },
    { ...freezeSpend(1, T), id: `freeze:${TODAY}:3` },
    { ...freezeSpend(1, T), id: "freeze:2026-03-01:1" },
    { ...themeSpend("mint", T), id: "theme:gold" },
    { ...themeSpend("mint", T), id: "theme:mint:x" },
    { ...archiveSpend(T), id: "archive:1", amount: 1 },
    null,
    "hint:maze-easy:1",
    {},
  ];
  expect(mergeImported(SERVER, forged)).toEqual({ added: [], paid: [] });
});

test("import: day, reason and level come from the id and the time", () => {
  const hint = hintSpend("maze-easy", 1, T);
  const lying = { ...hint, day: "2020-01-01", reason: "solve", levelId: "x" };
  expect(mergeImported(SERVER, [lying]).added).toEqual([hint]);
});

// --- badges ----------------------------------------------------------------

const TYPES = ["gems", "maze", "trail", "blocks"];
const NOBODY: PlayerState = {
  solves: {},
  daySolves: {},
  ledger: [],
  hearts: [],
  shares: 0,
  levels: LEVELS,
  today: TODAY,
};

test("badges: none at the start, ids are unique", () => {
  expect(earnedBadges(NOBODY, TYPES)).toEqual([]);
  const ids = badges(TYPES).map((b) => b.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const b of badges(TYPES)) {
    // The goals of one count tell themselves apart, in every language.
    const [en, vi] = [b.name.en, b.name.vi].map((name) => name.includes("{n}"));
    expect(vi).toBe(en);
    expect(en && b.times).toBeFalsy();
  }
});

test("badges: first solve, hints and speed", () => {
  const solve = (ms: number, hinted: boolean) =>
    earnedBadges({ ...NOBODY, solves: { "gems-hard": { ms, hinted } } }, TYPES);
  expect(solve(29_999, false)).toEqual([
    "first-solve",
    "first-no-hint",
    "type-gems-1",
    "speed",
    "quick",
  ]);
  expect(solve(60_000, true)).toEqual(["first-solve", "type-gems-1"]);
});

test("badges: a growing catalog takes none away", () => {
  const state = {
    ...NOBODY,
    solves: Object.fromEntries(
      LEVELS.map((l) => [l.id, { ms: 1000, hinted: false }]),
    ),
    daySolves: { [TODAY]: LEVELS.map((l) => l.id) },
  };
  const more = LEVELS.map((l) => ({ ...l, id: `${l.id}-b`, added: TODAY }));
  const got = earnedBadges(state, TYPES);
  expect(got).toEqual(
    expect.arrayContaining(["daily", "trio", "week", "month"]),
  );
  expect(
    earnedBadges({ ...state, levels: [...LEVELS, ...more] }, TYPES),
  ).toEqual(got);
});

test("badges: bad day keys are ignored", () => {
  const ids = LEVELS.map((l) => l.id);
  const daySolves = { "": ids, x: ids, "2026-03-01~7": ids };
  expect(earnedBadges({ ...NOBODY, daySolves }, TYPES)).toEqual([]);
});

test("badges: streak, favorites and sharing", () => {
  const got = earnedBadges(
    {
      ...NOBODY,
      daySolves: Object.fromEntries(
        run("2026-02-01", 7).map((d) => [d, ["x"]]),
      ),
      hearts: ["a", "b", "c", "d", "e"],
      shares: 1,
    },
    TYPES,
  );
  expect(got).toEqual([
    "first-heart",
    "first-share",
    "streak-3",
    "streak-5",
    "streak-7",
    "days-7",
    "hearts-5",
  ]);
});

test("badges: habits count days, weeks and picks once each", () => {
  const week = run("2026-03-02", 7); // Monday to Sunday
  const daySolves = Object.fromEntries(
    week.map((d) => [d, LEVELS.map((l) => l.id)]),
  );
  const state = {
    ...NOBODY,
    levels: LEVELS.map((l) => ({ ...l, added: "2026-02-25" })),
    solves: Object.fromEntries(
      LEVELS.map((l) => [l.id, { ms: 90_000, hinted: false }]),
    ),
    daySolves: { ...daySolves, "2026-03-10": [] } as Record<string, string[]>,
  };
  const counts = (s: typeof state) =>
    Object.fromEntries(
      badgeCounts(s, TYPES).map(({ badge, count }) => [badge.id, count]),
    );
  expect(counts(state)).toMatchObject({
    "days-7": 7,
    weekend: 1,
    "full-week": 1,
    // Solved again all week, still one week and one month.
    week: 1,
    month: 1,
    "daily-7": 7,
    trio: 7,
    "burst-10": 12,
    "explorer-4": 4,
    "mixer-5": 4,
    fresh: 12,
    ladder: 4,
    "no-hint-10": 12,
    "brave-5": 4,
    "timed-5": 4,
    quick: 0,
  });
  const { [week[2] ?? ""]: _, ...gap } = daySolves;
  expect(counts({ ...state, daySolves: gap })).toMatchObject({
    weekend: 1,
    "full-week": 0,
  });
  const late = state.levels.map((l) => ({ ...l, added: "2026-02-23" }));
  expect(counts({ ...state, levels: late })).toMatchObject({ fresh: 0 });
});

test("badges: a super hard solve does not block easy to hard in a type", () => {
  const levels = (["easy", "medium", "hard", "superhard"] as const).map(
    (difficulty): LevelEntry => ({
      id: `gems-${difficulty}`,
      type: "gems",
      no: 1,
      difficulty,
      added: "2026-01-01",
    }),
  );
  const solves = Object.fromEntries(
    levels.map((l) => [l.id, { ms: 90_000, hinted: false }]),
  );
  const ladder = badgeCounts({ ...NOBODY, levels, solves }, TYPES).find(
    ({ badge }) => badge.id === "ladder",
  );
  expect(ladder?.count).toBe(1);
});

test("badges: stars, themes, a freeze and the archive from the ledger", () => {
  const ledger = [
    solveEarn("gems-hard", 60, T),
    themeSpend("mint", T),
    freezeSpend(1, T),
    archiveSpend(T),
  ];
  expect(earnedBadges({ ...NOBODY, ledger }, TYPES)).toEqual([
    "stars-50",
    "themes",
    "first-freeze",
    "archive",
  ]);
});

test("badges: the latest first, each with its time", () => {
  const day = (n: number) => T + n * DAY_MS;
  const solves = {
    "gems-easy": { at: day(0), ms: 90_000, hinted: true },
    "maze-easy": { at: day(1), ms: 90_000, hinted: false },
  };
  const state = {
    ...NOBODY,
    solves,
    daySolves: {
      [TODAY]: ["gems-easy"],
      [addDays(TODAY, 1)]: ["maze-easy"],
      // Solved again: the badge of three days in a row, at noon.
      [addDays(TODAY, 2)]: ["maze-easy"],
    },
    ledger: [themeSpend("mint", day(1) + 5)],
    hearts: ["gems-easy"],
    today: addDays(TODAY, 4),
  };
  const got = earnedBadges(state, TYPES);
  const earned = badges(TYPES).filter((b) => got.includes(b.id));
  const dated = byLatest(state, earned);
  expect(byLatest(state, earned, 3)).toEqual(dated.slice(0, 3));
  const at = Object.fromEntries(dated.map((d) => [d.badge.id, d.at]));
  expect(dated).toHaveLength(got.length);
  expect(at).toMatchObject({
    "first-solve": day(0),
    "type-gems-1": day(0),
    "first-no-hint": day(1),
    themes: day(1) + 5,
    "streak-3": Date.parse(`${addDays(TODAY, 2)}T12:00Z`),
    "first-heart": undefined,
  });
  expect(dated[0]?.badge.id).toBe("streak-3");
  expect(dated.at(-1)?.badge.id).toBe("first-heart");
});
