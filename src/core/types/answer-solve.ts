import {
  type AnswerData,
  type Clue,
  LETTERS,
  levelProblem,
  MAX_NUMBER,
  type Puzzle,
  parse,
  same,
  type Values,
} from "./answer-sim.ts";

// Finds the numbers of the letters, for the hints, the solved board and the
// level check: tries every number a letter may have, always in the line
// with the fewest letters still open.

const BUDGET = 3_000_000;

const open = (c: Clue, v: Values) =>
  c.letters.filter((k) => Number.isNaN(v[k]));
const holds = (c: Clue, v: Values) => same(c.left(v), c.right(v));

/** The line with the fewest open letters, one at least. */
function nearest(clues: readonly Clue[], v: Values): Clue | undefined {
  let best: Clue | undefined;
  for (const c of clues) {
    const n = open(c, v).length;
    if (n > 0 && (!best || n < open(best, v).length)) best = c;
  }
  return best;
}

const nothing = (): number[] => Array(LETTERS.length).fill(Number.NaN);

/** The letters' numbers, when exactly one set of them fits. */
function solve(p: Puzzle): Values | "none" | "multiple" | "unknown" {
  let steps = 0;
  let found: Values | null = null;
  /** True: stop looking. */
  const search = (v: number[]): boolean => {
    const clue = nearest(p.clues, v);
    if (!clue) {
      if (found) return true;
      found = [...v];
      return false;
    }
    const k = open(clue, v)[0] as number;
    const settled = p.clues.filter((c) => {
      const left = open(c, v);
      return left.length === 1 && left[0] === k;
    });
    for (let n = 0; n <= MAX_NUMBER; n++) {
      if (++steps > BUDGET) return true;
      v[k] = n;
      if (settled.every((c) => holds(c, v)) && search(v)) return true;
    }
    v[k] = Number.NaN;
    return false;
  };
  const stopped = search(nothing());
  if (steps > BUDGET) return "unknown";
  if (stopped) return "multiple";
  return found ?? "none";
}

const puzzleOf = (data: unknown): Puzzle | null => {
  if (levelProblem(data)) return null;
  return parse((data as AnswerData).lines) as Puzzle;
};

/** Whether the lines give one number for each letter, and the stored answer. */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  const p = puzzleOf(data);
  const v = p ? solve(p) : "none";
  if (!p || typeof v === "string") return v as "none";
  return same(p.asked(v), Number((data as AnswerData).answer))
    ? "unique"
    : "none";
}

/** Always a line with one open letter, which it settles: no trying at all. */
export function direct(data: unknown): boolean {
  const p = puzzleOf(data);
  if (!p) return false;
  const v = nothing();
  for (;;) {
    const clue = nearest(p.clues, v);
    if (!clue) return true;
    const [k, ...more] = open(clue, v) as [number];
    if (more.length) return false;
    const fits: number[] = [];
    for (let n = 0; n <= MAX_NUMBER; n++) {
      v[k] = n;
      if (holds(clue, v)) fits.push(n);
    }
    if (fits.length !== 1) return false;
    v[k] = fits[0] as number;
  }
}

/** Each letter with its number, in an order a player could find them. */
export function lettersInOrder(data: unknown): [string, number][] {
  const p = puzzleOf(data);
  const all = p ? solve(p) : "none";
  if (!p || typeof all === "string") return [];
  const v = nothing();
  const out: [string, number][] = [];
  for (let c = nearest(p.clues, v); c; c = nearest(p.clues, v)) {
    const k = open(c, v)[0] as number;
    v[k] = all[k] as number;
    out.push([LETTERS[k] as string, v[k]]);
  }
  return out;
}
