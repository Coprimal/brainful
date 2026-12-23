import type { VerifyResult } from "./common.ts";

// The matrix rules without zod (Missing Picture), for `matrix.ts` (after its
// schema parse), the rules in `matrix-solve.ts` and the client's view, whose
// lazy chunk must not carry zod: a level and the check.
//
// A level is a round of questions. Each shows a 3×3 grid of pictures whose
// last place is empty, and six pictures, one of which belongs there.

export const SHAPES = [
  "circle",
  "square",
  "triangle",
  "diamond",
  "star",
  "arrow",
] as const;
export type Shape = (typeof SHAPES)[number];

/** What a figure can have, with the first and the last value. */
export const RANGES = {
  /** Empty, the lower half, full. */
  fill: [0, 2],
  size: [0, 2],
  /** So many of the same figure. */
  count: [1, 9],
  /** Eighths of a turn, clockwise from pointing up; only for arrows. */
  turn: [0, 7],
} as const;
export type Scale = keyof typeof RANGES;
export const SCALES = Object.keys(RANGES) as Scale[];

/** All pictures of a question have the same scales. */
export type Figure = { shape: Shape } & { [S in Scale]?: number };
/** 2×2 or 3×3 dots, row by row: `*` is filled, `.` is not. */
export type Dots = string;

/** `answer`: the place of the right one among `options`. */
export type Question =
  | { kind: "figure"; cells: Figure[]; options: Figure[]; answer: number }
  | { kind: "dots"; cells: Dots[]; options: Dots[]; answer: number };
export type Picture = Figure | Dots;

/** A level's `data` once it has passed `matrix.ts`'s schema. */
export type MatrixData = { questions: Question[] };

export const MIN_QUESTIONS = 3;
export const MAX_QUESTIONS = 5;
export const CELLS = 8;
export const OPTIONS = 6;
/** More at once is a memory test. */
export const MAX_CHANGING = 3;

/** One text per picture: equal pictures, equal texts. */
export const keyOf = (p: Picture): string =>
  typeof p === "string"
    ? p
    : [p.shape, ...SCALES.map((s) => p[s] ?? "")].join();

const isInt = (n: unknown, min: number, max: number): boolean =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

const figureOk = (p: unknown): boolean => {
  if (typeof p !== "object" || p === null) return false;
  const f = p as Record<string, unknown>;
  return (
    (SHAPES as readonly unknown[]).includes(f.shape) &&
    SCALES.every((s) => {
      const [min, max] = RANGES[s];
      return f[s] === undefined || isInt(f[s], min, max);
    })
  );
};

function figuresProblem(cells: Figure[], options: Figure[]): string | null {
  const all = [...cells, ...options];
  if (!all.every(figureOk)) return "picture";
  const first = cells[0] as Figure;
  const has = SCALES.filter((s) => first[s] !== undefined);
  if (!all.every((p) => SCALES.every((s) => has.includes(s) === s in p)))
    return "mixed-properties";
  // Any other shape looks the same after a turn.
  if (!all.every((p) => (p.shape === "arrow") === has.includes("turn")))
    return "turn-without-arrow";
  // Many small figures: their sizes would be hard to tell apart.
  if (has.includes("size") && has.includes("count")) return "size-and-count";
  const varies = (list: Figure[], k: "shape" | Scale) =>
    new Set(list.map((p) => p[k])).size > 1;
  if (has.some((s) => !varies(all, s))) return "idle-property";
  const changing = (["shape", ...has] as const).filter((k) => varies(cells, k));
  return changing.length === 0 || changing.length > MAX_CHANGING
    ? "changing"
    : null;
}

function questionProblem(q: unknown): string | null {
  if (typeof q !== "object" || q === null) return "question";
  const { kind, cells, options, answer } = q as Record<string, unknown>;
  if (!Array.isArray(cells) || cells.length !== CELLS) return "cells";
  if (!Array.isArray(options) || options.length !== OPTIONS) return "options";
  if (!isInt(answer, 0, OPTIONS - 1)) return "answer";
  if (kind === "dots") {
    const n = typeof cells[0] === "string" ? cells[0].length : 0;
    const ok = (p: unknown) =>
      typeof p === "string" && p.length === n && /^[.*]+$/.test(p);
    if ((n !== 4 && n !== 9) || ![...cells, ...options].every(ok))
      return "picture";
  } else if (kind === "figure") {
    const problem = figuresProblem(cells, options);
    if (problem) return problem;
  } else return "kind";
  if (new Set(options.map(keyOf)).size !== OPTIONS) return "equal-options";
  return null;
}

/**
 * Why `data` is not a playable level, or null when it is. Whether a question
 * has one answer is `unique`'s to say. Never throws.
 */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { questions } = data as Record<string, unknown>;
  if (!Array.isArray(questions)) return "questions";
  if (questions.length < MIN_QUESTIONS || questions.length > MAX_QUESTIONS)
    return "questions";
  for (const q of questions) {
    const problem = questionProblem(q);
    if (problem) return problem;
  }
  return null;
}

/** The right picks, one place per question. */
export const answersOf = (d: MatrixData): number[] =>
  d.questions.map((q) => q.answer);

/** Whether every question got its right picture. */
export function check(d: MatrixData, picks: readonly number[]): VerifyResult {
  if (picks.length !== d.questions.length)
    return { ok: false, reason: "count" };
  return d.questions.every((q, i) => q.answer === picks[i])
    ? { ok: true }
    : { ok: false, reason: "wrong" };
}
