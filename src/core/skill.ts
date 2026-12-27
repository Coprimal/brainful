import type { Difficulty } from "./level.ts";

// How hard a level is, as a number: 0 is the middle of its type, more is
// harder. The browser bundles this file, so it takes only types from level.ts
// (zod) and never imports the registry (every type's rules and solvers).

/** How far the guesses of a type spread. */
const SPREAD = 0.7;

/** Below -EDGE a guess is easy, above EDGE hard. */
const EDGE = 0.3;

/** The guess for a level known only by its band. */
const MIDDLE: Readonly<Record<Difficulty, number>> = {
  easy: -0.68,
  medium: 0,
  hard: 0.68,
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
};

/**
 * The machine's first guess of how hard each level is, by ID: from its rank by
 * `effort` within its type, else the middle of its band. Only the rank counts,
 * because each type measures its effort in its own unit.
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
    levels.map(({ id, type, difficulty, effort }) => {
      if (effort === undefined) return [id, MIDDLE[difficulty ?? "medium"]];
      const ofType = efforts.get(type) ?? [];
      const below = ofType.filter((e) => e < effort).length;
      const same = ofType.filter((e) => e === effort).length;
      const rank = below + (same - 1) / 2; // equal efforts share the mean rank
      return [id, SPREAD * invNorm((rank + 0.5) / ofType.length)];
    }),
  );
}

export function bandOf(guess: number): Difficulty {
  if (guess < -EDGE) return "easy";
  return guess > EDGE ? "hard" : "medium";
}
