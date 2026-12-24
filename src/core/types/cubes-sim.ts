import type { VerifyResult } from "./common.ts";

// The rules of Count the Cubes without zod, for `cubes.ts` (after its schema
// parse) and the client's view, whose lazy chunk must not carry zod: a level,
// the four kinds of question and their answers.
//
// Every question is about one solid of unit cubes in a box. All four kinds are
// counted cube by cube, so there is no formula to get wrong.

export type Axis = "x" | "y" | "z";
/**
 * A straight hole one cube wide along `axis`; `a` and `b` are its two other
 * coordinates in the order x, y, z.
 */
export type Hole = { axis: Axis; a: number; b: number };

export type Row =
  /** How many cubes are there? Under a cube it is filled. */
  | { kind: "stack"; heights: string[] }
  /** How many more make it a full box, as wide, deep and high as it is? */
  | { kind: "missing"; heights: string[] }
  /** Painted all round: how many cubes have exactly `sides` painted sides? */
  | { kind: "painted"; heights: string[]; sides: number }
  /** A full cube with holes: how many cubes are left? */
  | { kind: "drilled"; size: number; holes: Hole[] };
export type Kind = Row["kind"];

/** A level's `data` once it has passed `cubes.ts`'s schema. */
export type CubesData = { rows: Row[] };

export const MIN_ROWS = 3;
export const MAX_ROWS = 5;
/** Cells along a side of the floor, and cubes on top of each other. */
export const MAX_SIDE = 4;
export const MIN_SIZE = 2;
export const MAX_HOLES = 3;
/** A cube has six sides. */
export const MAX_PAINTED = 6;
/** Two digits: a building has 64 cubes at most. */
export const MAX_NUMBER = 99;

/** The cubes of a question in the box round them, `z` from the bottom. */
export type Solid = {
  w: number;
  d: number;
  top: number;
  has: (x: number, y: number, z: number) => boolean;
};

export function solidOf(row: Row): Solid {
  if (row.kind === "drilled") {
    const { size, holes } = row;
    const isIn = (v: number) => v >= 0 && v < size;
    return {
      w: size,
      d: size,
      top: size,
      has: (x, y, z) =>
        isIn(x) &&
        isIn(y) &&
        isIn(z) &&
        !holes.some(({ axis, a, b }) => {
          const [p, q] = axis === "x" ? [y, z] : axis === "y" ? [x, z] : [x, y];
          return p === a && q === b;
        }),
    };
  }
  const high = row.heights.map((line) => Array.from(line, Number));
  return {
    w: high[0]?.length ?? 0,
    d: high.length,
    top: Math.max(...high.flat()),
    has: (x, y, z) => z >= 0 && z < (high[y]?.[x] ?? 0),
  };
}

const SIDES = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

/** Whether the question counts the place (x, y, z) of its box. */
export function countedIn(row: Row): Solid["has"] {
  const { has } = solidOf(row);
  if (row.kind === "missing") return (x, y, z) => !has(x, y, z);
  if (row.kind !== "painted") return has;
  return (x, y, z) =>
    has(x, y, z) &&
    SIDES.filter(([i, j, k]) => !has(x + i, y + j, z + k)).length === row.sides;
}

/** How many count in each layer, from the bottom up. */
export function layersOf(row: Row): number[] {
  const { w, d, top } = solidOf(row);
  const counts = countedIn(row);
  return Array.from({ length: top }, (_, z) => {
    let n = 0;
    for (let y = 0; y < d; y++)
      for (let x = 0; x < w; x++) if (counts(x, y, z)) n++;
    return n;
  });
}

export const answerOf = (row: Row): number =>
  layersOf(row).reduce((sum, n) => sum + n, 0);

const isWhole = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;

function heightsProblem(heights: unknown): string | null {
  if (!Array.isArray(heights)) return "heights";
  if (!isWhole(heights.length, 1, MAX_SIDE)) return "heights";
  const line = new RegExp(`^[0-${MAX_SIDE}]{1,${MAX_SIDE}}$`);
  if (!heights.every((h) => typeof h === "string" && line.test(h)))
    return "heights";
  return heights.some((h) => h.length !== heights[0].length) ? "heights" : null;
}

/** A side of the floor without a cube: how wide is the full box then? */
const hasBareEdge = (heights: readonly string[]): boolean => {
  const last = (heights[0]?.length ?? 1) - 1;
  const lines = [
    heights[0],
    heights[heights.length - 1],
    heights.map((h) => h[0]).join(""),
    heights.map((h) => h[last]).join(""),
  ];
  return lines.some((line) => /^0*$/.test(line ?? ""));
};

function holesProblem(size: unknown, holes: unknown): string | null {
  if (!isWhole(size, MIN_SIZE, MAX_SIDE)) return "size";
  if (!Array.isArray(holes) || !isWhole(holes.length, 1, MAX_HOLES))
    return "holes";
  for (const hole of holes) {
    if (typeof hole !== "object" || hole === null) return "hole";
    const { axis, a, b } = hole as Record<string, unknown>;
    if (axis !== "x" && axis !== "y" && axis !== "z") return "hole";
    if (![a, b].every((n) => isWhole(n, 0, size - 1))) return "hole";
  }
  const texts = holes.map(({ axis, a, b }: Hole) => `${axis}${a}${b}`);
  return new Set(texts).size < holes.length ? "equal-holes" : null;
}

function rowProblem(row: unknown): string | null {
  if (typeof row !== "object" || row === null) return "row";
  const { kind, heights, sides, size, holes } = row as Record<string, unknown>;
  if (kind === "drilled") {
    const problem = holesProblem(size, holes);
    if (problem) return problem;
  } else if (kind === "stack" || kind === "missing" || kind === "painted") {
    const problem = heightsProblem(heights);
    if (problem) return problem;
    if (kind === "painted" && !isWhole(sides, 0, MAX_PAINTED)) return "sides";
    if (kind === "missing" && hasBareEdge(heights as string[]))
      return "bare-edge";
  } else return "kind";
  return answerOf(row as Row) === 0 ? "nothing-to-count" : null;
}

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows } = data as Record<string, unknown>;
  if (!Array.isArray(rows)) return "rows";
  if (!isWhole(rows.length, MIN_ROWS, MAX_ROWS)) return "rows";
  for (const row of rows) {
    const problem = rowProblem(row);
    if (problem) return problem;
  }
  const texts = rows.map((row) => JSON.stringify(row));
  return new Set(texts).size < rows.length ? "equal-rows" : null;
}

/** The right numbers, one per question. */
export const answersOf = (d: CubesData): number[] => d.rows.map(answerOf);

/** Whether every question got its number. */
export function check(d: CubesData, numbers: readonly number[]): VerifyResult {
  if (numbers.length !== d.rows.length) return { ok: false, reason: "count" };
  return answersOf(d).every((n, i) => n === numbers[i])
    ? { ok: true }
    : { ok: false, reason: "wrong" };
}
