import type { VerifyResult } from "./common.ts";

// The rules of the sight type (Lines of Sight) without zod: the level guard
// and the check, for `sight.ts` (after its schema parse), the search in
// `sight-solve.ts` and the client's view, whose lazy chunk must not carry zod.
//
// Every row and column holds each shape (`a`, `b`, `c`) once; the other cells
// stay empty. A shape at the edge is the first one seen from there, over the
// empty cells. The rows of a board are strings, `.` for an empty cell.

export const MIN_SIZE = 3;
export const MAX_SIZE = 5;
export const MIN_SHAPES = 2;
export const MAX_SHAPES = 3;
export const NONE = ".";

export const SIDES = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof SIDES)[number];

/** A level's `data` once it has passed `sight.ts`'s schema. A side reads from
 * the left or from the top, `.` where nothing is shown. */
export type SightData = Record<Side, string> & {
  n: number;
  /** How many shapes: the first ones of a, b, c. */
  shapes: number;
  /** Shapes put down from the start, `.` for the cells the player fills. */
  givens?: string[];
};

export const shapesOf = ({ shapes }: SightData): string[] =>
  ["a", "b", "c"].slice(0, shapes);

const isLine = (v: unknown, n: number, shapes: number): v is string =>
  typeof v === "string" &&
  v.length === n &&
  [...v].every((c) => c === NONE || "abc".slice(0, shapes).includes(c));

const isSize = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

const columnOf = (rows: readonly string[], x: number) =>
  rows.map((r) => r[x] ?? NONE).join("");

/** The rows, then the columns. */
export const linesOf = (rows: readonly string[]): string[] => [
  ...rows,
  ...rows.map((_, x) => columnOf(rows, x)),
];

/** What stands at the two ends of each line of `linesOf`, first end first. */
export const endsOf = (d: SightData): [string, string][] => [
  ...[...d.left].map((c, y): [string, string] => [c, d.right[y] ?? NONE]),
  ...[...d.top].map((c, x): [string, string] => [c, d.bottom[x] ?? NONE]),
];

const repeats = (line: string) =>
  [..."abc"].some((s) => line.split(s).length > 2);

/** Why `data` is not a playable level, or null when it is. Whether it has one
 * answer takes a search, which is not run at verify. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const d = data as Record<string, unknown>;
  const { n, shapes, givens } = d;
  if (!isSize(n, MIN_SIZE, MAX_SIZE)) return "size";
  if (!isSize(shapes, MIN_SHAPES, Math.min(MAX_SHAPES, n - 1))) return "shapes";
  if (!SIDES.every((side) => isLine(d[side], n, shapes))) return "side";
  if (givens === undefined) return null;
  if (
    !Array.isArray(givens) ||
    givens.length !== n ||
    !givens.every((r) => isLine(r, n, shapes))
  )
    return "givens";
  return linesOf(givens).some(repeats) ? "givens-repeat" : null;
}

/** The first shape of a line, or `.`. */
export const seen = (line: string) => [...line].find((c) => c !== NONE) ?? NONE;

export const flip = (line: string) => [...line].reverse().join("");

/** Checks a full board against a playable level. */
export function check(d: SightData, rows: unknown): VerifyResult {
  const { n, shapes, givens } = d;
  if (
    !Array.isArray(rows) ||
    rows.length !== n ||
    !rows.every((r) => isLine(r, n, shapes))
  )
    return { ok: false, reason: "bad-board" };
  const board = rows as string[];
  const kept = givens?.every((r, y) =>
    [...r].every((c, x) => c === NONE || c === board[y]?.[x]),
  );
  if (kept === false) return { ok: false, reason: "given-changed" };
  const lines = linesOf(board);
  if (lines.some(repeats)) return { ok: false, reason: "repeat" };
  if (lines.some((l) => !shapesOf(d).every((s) => l.includes(s))))
    return { ok: false, reason: "missing" };
  const wrong = endsOf(d).some(([first, last], i) => {
    const line = lines[i] ?? "";
    return (
      (first !== NONE && first !== seen(line)) ||
      (last !== NONE && last !== seen(flip(line)))
    );
  });
  return wrong ? { ok: false, reason: "view" } : { ok: true };
}
