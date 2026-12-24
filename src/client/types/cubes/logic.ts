import { type View, viewSize } from "../../../core/iso.ts";
import {
  answerOf,
  type CubesData,
  MAX_NUMBER,
  type Row,
  solidOf,
} from "../../../core/types/cubes-sim.ts";

// The pure part of Count the Cubes: typing the numbers, what a hint does, and
// where the layers go when a building is taken apart. No DOM, no i18n.

/** What is typed for each question; "" is an empty box. */
export type Typed = readonly string[];

export const startOf = (d: CubesData): Typed => d.rows.map(() => "");

const DIGITS = String(MAX_NUMBER).length;

/** The number with one more digit, or with `over` a new number that starts
 * with it; the same text when it takes no more. */
export function type(digits: string, n: number, over = false): string {
  if (over || digits === "0") return String(n);
  return digits.length >= DIGITS ? digits : digits + n;
}

export const put = (typed: Typed, at: number, digits: string): Typed =>
  typed.map((t, i) => (i === at ? digits : t));

/** The round to hand in, once every question has a number. */
export const submissionOf = (typed: Typed): { numbers: number[] } | null =>
  typed.every((t) => t !== "") ? { numbers: typed.map(Number) } : null;

const isRight = (row: Row | undefined, digits: string | undefined): boolean =>
  row !== undefined && digits === String(answerOf(row));

/** How many questions have their right number. */
export const rightOf = (d: CubesData, typed: Typed): number =>
  d.rows.filter((row, i) => isRight(row, typed[i])).length;

/** A review's numbers, only when they are all right; else none. */
export function reviewTyped(d: CubesData, submission: unknown): Typed {
  const numbers = (submission as { numbers?: unknown } | null)?.numbers;
  if (!Array.isArray(numbers) || numbers.length !== d.rows.length)
    return startOf(d);
  const typed = numbers.map(String);
  return rightOf(d, typed) === typed.length ? typed : startOf(d);
}

/** How much of a building hints have shown. */
export const WHOLE = 0;
/** Taken apart into its layers. */
export const APART = 1;
/** With the number of each layer that counts. */
export const COUNTED = 2;

/** `show` takes building `at` to `stage`, `put` writes its right number. */
export type Hint =
  | { kind: "show"; at: number; stage: number }
  | { kind: "put"; at: number; digits: string };

/**
 * The next hint for the question shown, or for the first one after it that is
 * not right yet. Null when all are right.
 */
export function nextHint(
  d: CubesData,
  typed: Typed,
  at: number,
  stages: readonly number[],
): Hint | null {
  const order = d.rows.map((_, i) => (at + i) % d.rows.length);
  const to = order.find((i) => !isRight(d.rows[i], typed[i]));
  const row = d.rows[to ?? -1];
  if (to === undefined || !row) return null;
  const stage = stages[to] ?? WHOLE;
  return stage < COUNTED
    ? { kind: "show", at: to, stage: stage + 1 }
    : { kind: "put", at: to, digits: String(answerOf(row)) };
}

/** The picture's floor and height: large enough for every building of a round. */
export type Room = Pick<View, "w" | "h" | "top">;

export function roomOf(rows: readonly Row[]): Room {
  const all = rows.map(solidOf);
  return {
    w: Math.max(...all.map((s) => s.w)),
    h: Math.max(...all.map((s) => s.d)),
    top: Math.max(...all.map((s) => s.top)),
  };
}

/** The line of words under a layer, in board units. */
export const CAPTION = 24;

/** Two columns have to be worth it: below each other they read as a tower. */
const MUCH = 1.25;

export type Spot = {
  /** The layer, from the bottom up. */
  z: number;
  /** Where the middle of its floor is drawn, and how large. */
  x: number;
  y: number;
  scale: number;
  /** The middle of its caption. */
  caption: number;
};

/**
 * Where the layers of a building go in the picture of `room`, the top one
 * first: below each other, or in two columns where that leaves them much larger.
 * They keep their places when they turn.
 */
export function spread(room: Room, row: Row, tilt?: number): Spot[] {
  const { w, d, top } = solidOf(row);
  const sizes = (tilt?: number) => ({
    full: viewSize({ ...room, angle: 0, tilt }, 0),
    slab: viewSize({ w, h: d, top: 1, angle: 0, tilt }, 0),
  });
  const plan = (cols: number, { full, slab }: ReturnType<typeof sizes>) => {
    const wide = full.width / cols;
    const high = full.height / Math.ceil(top / cols);
    const scale = Math.min(
      1,
      wide / slab.width,
      (high - CAPTION) / slab.height,
    );
    return { cols, wide, high, scale };
  };
  // The columns are chosen for the home view, and stay when the board leans.
  const home = sizes();
  const isTwo = plan(2, home).scale > MUCH * plan(1, home).scale;
  const now = sizes(tilt);
  const { full, slab } = now;
  const { cols, wide, high, scale } = plan(isTwo ? 2 : 1, now);
  return Array.from({ length: top }, (_, i) => {
    const line = Math.floor(i / cols);
    // The last line may have a single layer: it stands in the middle.
    const inLine = Math.min(cols, top - line * cols);
    const tall = slab.height * scale;
    const from = full.y + line * high + (high - tall - CAPTION) / 2;
    return {
      z: top - 1 - i,
      x: ((i % cols) - (inLine - 1) / 2) * wide,
      y: from - slab.y * scale,
      scale,
      caption: from + tall + CAPTION / 2,
    };
  });
}
