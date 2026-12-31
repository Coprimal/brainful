import type { Difficulty, Ranked } from "./level.ts";
import type { Answer } from "./vote.ts";

// How hard a level is, as a number: 0 is the middle of its type, more is
// harder. A player's skill in a type is on the same scale. The browser bundles
// this file, so it takes only types from its neighbours (level.ts brings zod)
// and never imports the registry (every type's rules and solvers).

/** How far the guesses of a type spread. */
const SPREAD = 0.7;

/** Below this guess a level is easy: the 20 % mark of the guesses of a type. */
const EASY_BELOW = -0.59;
/** Above this one it is hard: the 70 % mark. */
const HARD_ABOVE = 0.37;

/** The guess for a level known only by its band. */
const MIDDLE: Readonly<Record<Difficulty, number>> = {
  easy: -0.68,
  medium: 0,
  hard: 0.68,
  superhard: 1.2,
};

/** Inverse of the standard normal distribution (Acklam), for 0 < p < 1. */
function invNorm(p: number): number {
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p > 1 - lo) return -invNorm(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) *
      q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  );
}

type Guessable = {
  id: string;
  type: string;
  difficulty?: Difficulty;
  effort?: number;
  /** Worked out before, when the level was loaded. */
  guess?: number;
};

/**
 * The machine's first guess of how hard each level is, by ID: from its rank by
 * `effort` within its type, else the middle of its band. Only the rank counts,
 * because each type measures its effort in its own unit. A level that carries a
 * guess keeps it, since this list may be smaller than the one it was ranked in;
 * its effort still counts for the ranks of the others.
 */
export function guesses(levels: readonly Guessable[]): Map<string, number> {
  const efforts = new Map<string, number[]>();
  for (const { type, effort } of levels) {
    if (effort === undefined) continue;
    const ofType = efforts.get(type) ?? [];
    ofType.push(effort);
    efforts.set(type, ofType);
  }
  return new Map(
    levels.map(({ id, type, difficulty, effort, guess }) => {
      if (guess !== undefined) return [id, guess];
      if (effort === undefined) return [id, MIDDLE[difficulty ?? "medium"]];
      const ofType = efforts.get(type) ?? [];
      const below = ofType.filter((e) => e < effort).length;
      const same = ofType.filter((e) => e === effort).length;
      const rank = below + (same - 1) / 2; // equal efforts share the mean rank
      return [id, SPREAD * invNorm((rank + 0.5) / ofType.length)];
    }),
  );
}

/** What players did with a level, or with several together. */
type Plays = { starts: number; solves: number };

/** A site without plays has this solve rate. */
const FIRST_RATE = 0.6;
/** How many starts the rate it is pulled toward counts as, for a site or type. */
const RATE_WEIGHT = 20;
/** The same for a level, pulled toward the rate its guess stands for. */
const GUESS_WEIGHT = 10;
/**
 * Few plays pull all levels together, so a fit is spread out again: this many
 * times as wide as the guesses.
 */
const WIDER = 1.5;
/** Starts per level at which half of that spreading is done. */
const FADE = 5;
/** A level's solve rate is never 0 or 1: their logit is infinite. */
const MIN_RATE = 0.001;

const logistic = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));
const mean = (xs: number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length;

/** Standard deviation. */
function spread(xs: number[]): number {
  const middle = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - middle) ** 2)));
}

/** How far the guesses of `count` levels with different efforts spread. */
const guessSpread = (count: number) =>
  SPREAD *
  spread(Array.from({ length: count }, (_, r) => invNorm((r + 0.5) / count)));

const total = (plays: readonly Plays[]): Plays => ({
  starts: plays.reduce((sum, p) => sum + p.starts, 0),
  solves: plays.reduce((sum, p) => sum + p.solves, 0),
});

/** The solve rate, pulled toward another one while there are few plays. */
const rate = ({ starts, solves }: Plays, toward: number, weight: number) =>
  (solves + weight * toward) / (starts + weight);

/** How hard the levels of one type are, around the mean of their guesses. */
function fitType(
  levels: readonly (Plays & { guess: number })[],
  typeRate: number,
): number[] {
  const middle = mean(levels.map((l) => l.guess));
  const raw = levels.map((level) => {
    const expected = logistic(logit(typeRate) - (level.guess - middle));
    const found = rate(level, expected, GUESS_WEIGHT);
    const kept = Math.min(1 - MIN_RATE, Math.max(MIN_RATE, found));
    return logit(typeRate) - logit(kept);
  });
  const starts = total(levels).starts / levels.length;
  const sd = spread(raw);
  // Fades in with the plays: at once, the first report in a type of equal
  // guesses would throw its level to the end of the scale.
  const scale =
    sd > 1e-9
      ? ((WIDER * guessSpread(levels.length)) / sd) **
        (starts / (starts + FADE))
      : 1;
  const rawMiddle = mean(raw);
  return raw.map((x) => middle + scale * (x - rawMiddle));
}

/**
 * How hard each level is (`d`), by ID, as its plays tell: its guess without
 * any, then more and more its solve rate against the others of its type. `n`
 * is how many starts that rests on. Only totals go in, because nothing is
 * stored about who played.
 */
export function fitLevels(
  levels: readonly Guessable[],
  totals: readonly (Plays & { id: string })[],
): Map<string, { d: number; n: number }> {
  const guess = guesses(levels);
  const playsOf = new Map(totals.map((plays) => [plays.id, plays]));
  const types = new Map<string, (Plays & { id: string; guess: number })[]>();
  for (const { id, type } of levels) {
    const { starts, solves } = playsOf.get(id) ?? { starts: 0, solves: 0 };
    const ofType = types.get(type) ?? [];
    // A solve can be counted without its start: they are separate reports.
    ofType.push({
      id,
      guess: guess.get(id) ?? 0,
      starts,
      solves: Math.min(solves, starts),
    });
    types.set(type, ofType);
  }

  const siteRate = rate(
    total([...types.values()].flat()),
    FIRST_RATE,
    RATE_WEIGHT,
  );
  const fitted = [...types.values()].map((ofType) => {
    const typeRate = rate(total(ofType), siteRate, RATE_WEIGHT);
    return {
      ofType,
      d: fitType(ofType, typeRate),
      // How much harder the type is than the site.
      offset: logit(siteRate) - logit(typeRate),
    };
  });
  // Centred, so that the types as a whole stay where their guesses put them.
  const middle = mean(fitted.map((type) => type.offset));
  return new Map(
    fitted.flatMap(({ ofType, d, offset }) =>
      ofType.map(({ id, starts }, i) => [
        id,
        { d: d[i] + offset - middle, n: starts },
      ]),
    ),
  );
}

export function bandOf(guess: number): Ranked {
  if (guess < EASY_BELOW) return "easy";
  return guess > HARD_ABOVE ? "hard" : "medium";
}

/** The skill of a player who is new to a type: a little below its middle. */
export const START = -0.5;
/** How far the first play moves the skill, at most. */
const STEP = 0.8;
/** How fast that shrinks: every play tells less than the one before. */
const SETTLE = 0.02;
/** How far an answer moves the skill. */
const ANSWERED: Readonly<Record<Answer, number>> = {
  "too-easy": 0.4,
  "about-right": 0,
  "too-hard": -0.4,
};
/** The chance to solve the level that is offered. */
const TARGET = 0.75;
/** What a level without plays may miss it by, so that new ones get played. */
const CURIOUS = 0.05;

/** The skill after one more play, on top of `plays` earlier ones. */
export const played = (
  skill: number,
  plays: number,
  d: number,
  solved: boolean,
): number =>
  skill +
  (STEP / (1 + SETTLE * plays)) * ((solved ? 1 : 0) - logistic(skill - d));

/** The skill after the answer to "How was this level?". */
export const said = (skill: number, answer: Answer): number =>
  skill + ANSWERED[answer];

type Offered = { id: string; difficulty: Difficulty; d: number; n: number };

/**
 * The level to offer: the one the player solves three times out of four; the
 * very first of a type is its easiest easy one. The first in the list on a tie.
 */
export function pick<T extends Offered>(
  levels: readonly T[],
  skill: number,
  plays: number,
): T | undefined {
  const easy = plays === 0 ? levels.filter((l) => l.difficulty === "easy") : [];
  const [from, cost] =
    easy.length > 0
      ? [easy, (l: T) => l.d]
      : [
          levels,
          (l: T) =>
            Math.abs(logistic(skill - l.d) - TARGET) -
            CURIOUS / Math.sqrt(1 + l.n),
        ];
  let best: T | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (const level of from) {
    const c = cost(level);
    if (c >= least) continue;
    best = level;
    least = c;
  }
  return best;
}
