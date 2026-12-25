import { addDays, weekStart } from "./day.ts";
import type { Difficulty, Level } from "./level.ts";

// The IQ test's rules: which puzzle comes next, and what the outcomes are
// worth. The browser bundles this file, so it takes only types from level.ts
// (zod) and never imports the registry (every type's rules and solvers).

/** How many puzzles a test has, each of another type. */
export const SIZE = 7;

/** A puzzle with a time limit from here on (seconds) is a long one. */
export const LONG_S = 500;

/** How long a test stays open after its first Start. */
export const OPEN_MS = 24 * 60 * 60 * 1000;

/**
 * Stored with each test. Once the mode is public it goes up by one with any
 * change to DIFFICULTY, STEPS, SLOPE, the prior or a type's `seconds`, but not
 * with a new SCALE.
 */
export const MODEL = 1;

/**
 * The score's own scale, by no standard: the theta of a test with nothing
 * solved is 0 %, that of one with every puzzle in under a quarter of its limit
 * is 100 %. They follow from DIFFICULTY, STEPS, SLOPE and the prior.
 */
export const SCALE = { zero: -2.2, full: 3.05 };

/** A player's average: this many of the last tests, of this many weeks. */
export const BOARD_TESTS = 3;
export const BOARD_WEEKS = 12;

/** 0 not solved, 1 solved, 2 in under half the limit, 3 in under a quarter. */
export type Outcome = 0 | 1 | 2 | 3;

/** A finished test; `week` is its Monday, `finishedAt` in epoch ms. */
export type Finished = {
  week: string;
  finishedAt: number;
  theta: number;
  se: number;
};

/** Where each label sits on the scale of theta. */
export const DIFFICULTY: Readonly<Record<Difficulty, number>> = {
  easy: -1.3,
  medium: 0,
  hard: 1.3,
};

const LABELS: readonly Difficulty[] = ["easy", "medium", "hard"];

/** How much harder than solving at all the outcomes 1, 2 and 3 are. */
const STEPS = [0, 0.6, 1.2];
const SLOPE = 1.7;

/** The values of theta that are weighed: -4 to 4 by 0.1. */
const GRID = Array.from({ length: 81 }, (_, i) => (i - 40) / 10);

/** The percentage points one of theta is worth. */
const POINTS = 100 / (SCALE.full - SCALE.zero);
/** Standard errors on each side of a 90 % range. */
const Z90 = 1.645;

const sum = (list: readonly number[]): number =>
  list.reduce((a, b) => a + b, 0);

const within = (score: number): number => Math.min(100, Math.max(0, score));

/** Math.round without its -0. */
const whole = (x: number): number => Math.round(x) + 0;

export const difficultyOf = (level: Pick<Level, "difficulty">): number =>
  DIFFICULTY[level.difficulty];

/** Whether a puzzle with this time limit is a long one. */
export const isLong = (limitS: number): boolean => limitS >= LONG_S;

/** The outcome of a puzzle that was solved in time. */
export function outcomeOf(ms: number, limitMs: number): 1 | 2 | 3 {
  if (ms * 4 < limitMs) return 3;
  return ms * 2 < limitMs ? 2 : 1;
}

/** The chance of getting at least to outcome k; everyone gets to 0. */
export function reach(theta: number, difficulty: number, k: number): number {
  if (k === 0) return 1;
  if (k > STEPS.length) return 0;
  return 1 / (1 + Math.exp(-SLOPE * (theta - difficulty - STEPS[k - 1])));
}

/**
 * The player's ability by the graded-response model: the mean of what the
 * outcomes leave of a standard normal prior, and its standard deviation.
 */
export function estimate(
  items: readonly { difficulty: number; outcome: Outcome }[],
): { theta: number; se: number } {
  // In logs, so that a long list cannot underflow.
  const logs = GRID.map((t) =>
    items.reduce(
      (log, { difficulty, outcome }) =>
        log +
        Math.log(
          reach(t, difficulty, outcome) - reach(t, difficulty, outcome + 1),
        ),
      (-t * t) / 2,
    ),
  );
  const top = Math.max(...logs);
  const weights = logs.map((log) => Math.exp(log - top));
  const total = sum(weights);
  const theta = sum(weights.map((w, i) => w * GRID[i])) / total;
  const spread = sum(weights.map((w, i) => w * (GRID[i] - theta) ** 2));
  return { theta, se: Math.sqrt(spread / total) };
}

/** The score shown for a theta: a whole percentage, 0 to 100. */
export const scoreOf = (theta: number): number =>
  within(Math.round(POINTS * (theta - SCALE.zero)));

/**
 * The bands of a score, lowest first, each from a theta on: the cuts of the
 * usual IQ classes (90, 110, 120, 130), with theta as a standard score. No
 * players' results stand behind them yet: once there are enough, fit them
 * here. A band is worked out when it is read, like the score, never stored.
 */
export const BANDS = [
  { id: "below", from: -Infinity },
  { id: "average", from: -2 / 3 },
  { id: "bright", from: 2 / 3 },
  { id: "smart", from: 4 / 3 },
  { id: "genius", from: 2 },
] as const;
export type Band = (typeof BANDS)[number]["id"];

/** The first score of each band. */
const BAND_SCORES = BANDS.map(({ from }) => scoreOf(from));

/** The scores of band `i`, both ends in it. */
export const bandRange = (i: number): [low: number, high: number] => [
  BAND_SCORES[i],
  (BAND_SCORES[i + 1] ?? 101) - 1,
];

/** The band a score is in. */
export function bandOf(score: number): Band {
  let i = BANDS.length - 1;
  while (i > 0 && score < BAND_SCORES[i]) i--;
  return BANDS[i].id;
}

/** The 90 % margin in points, not rounded: only for working on with it. */
const exactMargin = (se: number): number => Z90 * POINTS * se;

/** The 90 % margin as it is shown: whole points, so ranges are whole too. */
export const marginOf = (se: number): number => whole(exactMargin(se));

/** The range shown for a score, both ends within 0 to 100. */
export const rangeOf = (
  score: number,
  margin: number,
): [low: number, high: number] => [
  within(score - margin),
  within(score + margin),
];

/** The label after a puzzle: one harder when solved, else one easier. */
export function nextStep(label: Difficulty, outcome: Outcome): Difficulty {
  const i = LABELS.indexOf(label) + (outcome > 0 ? 1 : -1);
  return LABELS[Math.min(LABELS.length - 1, Math.max(0, i))];
}

/**
 * The labels of the `count` puzzles left, had every one gone unsolved. `last`
 * is the last closed puzzle; without one the test starts with medium.
 */
export function unplayed(
  last: { label: Difficulty; outcome: Outcome } | undefined,
  count: number,
): Difficulty[] {
  const labels: Difficulty[] = [];
  let label = last ? nextStep(last.label, last.outcome) : "medium";
  while (labels.length < count) {
    labels.push(label);
    label = nextStep(label, 0);
  }
  return labels;
}

/** The labels by distance from `wanted`, the harder of two equally near first. */
function nearest(wanted: Difficulty): Difficulty[] {
  const away = (label: Difficulty) =>
    Math.abs(LABELS.indexOf(label) - LABELS.indexOf(wanted));
  return [...LABELS].reverse().sort((a, b) => away(a) - away(b));
}

/**
 * Levels that no test has for now: their label says medium, and they play like
 * hard ones, so a miss there counts for too much. Until other levels have
 * their places.
 */
const HELD: ReadonlySet<string> = new Set(["l-m01", "f-m01", "p-m01"]);

/**
 * The next puzzle's level: of the wanted label, or else the nearest one, and
 * of a type not used yet. First those never met, then the one met longest ago;
 * among equals those not solved in normal play, then at random. Null when no
 * level is left. A `barred` level comes only when no other is left: a test
 * has at most one long puzzle. A level that is `HELD` never comes.
 */
export function pickLevel<
  T extends Pick<Level, "id" | "type" | "difficulty">,
>(options: {
  levels: readonly T[];
  wanted: Difficulty;
  /** The types this test has had. */
  usedTypes: ReadonlySet<string>;
  /** Level id -> when its clock last started in a test of this player (ms). */
  met: ReadonlyMap<string, number>;
  /** The ids of the levels this player solved in normal play. */
  solved: ReadonlySet<string>;
  /** Whether the level can be in a test; slow, so asked of one at a time. */
  canVary: (level: T) => boolean;
  /** A long level, in a test that has had one. */
  barred: (level: T) => boolean;
  /** Random numbers in [0, 1). */
  next: () => number;
}): T | null {
  const { wanted, usedTypes, met, solved, canVary, next, barred } = options;
  const levels = options.levels.filter((l) => !HELD.has(l.id));
  const open = levels.filter((l) => !barred(l));
  return (
    pickFrom(open) ?? (open.length < levels.length ? pickFrom(levels) : null)
  );

  function pickFrom(pool: readonly T[]): T | null {
    for (const label of nearest(wanted)) {
      const found = pool
        .filter((l) => l.difficulty === label && !usedTypes.has(l.type))
        .map((level) => ({
          level,
          met: met.get(level.id) ?? Number.NEGATIVE_INFINITY,
          solved: solved.has(level.id) ? 1 : 0,
          draw: next(),
        }))
        .sort((a, b) =>
          a.met === b.met
            ? a.solved - b.solved || a.draw - b.draw
            : a.met - b.met,
        )
        .find(({ level }) => canVary(level));
      if (found) return found.level;
    }
    return null;
  }
}

/** The first week that counts for averages: 12 weeks before today's Monday. */
export const boardFrom = (today: string): string =>
  addDays(weekStart(today), -7 * BOARD_WEEKS);

const byEnd = <T extends { finishedAt: number }>(tests: readonly T[]): T[] =>
  [...tests].sort((a, b) => a.finishedAt - b.finishedAt);

/** The mean theta of some tests, and that mean's standard error. */
const meanOf = (tests: readonly Pick<Finished, "theta" | "se">[]) => ({
  theta: sum(tests.map((t) => t.theta)) / tests.length,
  se: Math.sqrt(sum(tests.map((t) => t.se ** 2))) / tests.length,
});

/**
 * A player's average: the mean theta of the last 3 tests since the week
 * `from`, and only then a score. The leaderboard's SQL does the same.
 */
export function averageOf(
  tests: readonly Finished[],
  from: string,
): { score: number; margin: number; tests: number } | null {
  const last = byEnd(tests.filter((t) => t.week >= from)).slice(-BOARD_TESTS);
  if (last.length === 0) return null;
  const { theta, se } = meanOf(last);
  return { score: scoreOf(theta), margin: marginOf(se), tests: last.length };
}

/**
 * The last tests against as many before them, up to 3 each, in points. `clear`
 * when the change is larger than its 90 % margin, both before rounding.
 */
export function trendOf(
  tests: readonly Omit<Finished, "week">[],
): { change: number; margin: number; clear: boolean } | null {
  const k = Math.min(3, Math.floor(tests.length / 2));
  if (k === 0) return null;
  const sorted = byEnd(tests);
  const now = meanOf(sorted.slice(-k));
  const before = meanOf(sorted.slice(-2 * k, -k));
  const change = POINTS * (now.theta - before.theta);
  const margin = exactMargin(Math.hypot(now.se, before.se));
  return {
    change: whole(change),
    margin: whole(margin),
    clear: Math.abs(change) > margin,
  };
}
