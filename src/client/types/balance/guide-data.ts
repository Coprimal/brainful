import type { Mark } from "../../../core/types/balance-sim.ts";
import type { DemoText } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";

// The pure part of the balance guide: a made-up 4x4 board (not a level),
// solved but for a 2x2 block, each cell forced by one rule that the others
// leave open: a cell across an "x" mark, a cell across an "=" mark, a cell
// that would make three alike, and a row that needs its half of circles.
// The hand fills them one rule at a time while that rule lights up. A square
// takes two taps (circle, then square), as in the game. No DOM, no i18n
// runtime.

export type Rule = "diff" | "same" | "three" | "count";

/** The board, row by row: `0` circle, `1` square, `.` empty. */
export const BOARD = ["0..1", "0..1", "1010", "1100"] as const;

export const MARKS = [
  { x: 0, y: 1, side: "r", kind: "x" },
  { x: 2, y: 0, side: "r", kind: "=" },
] as const satisfies readonly Mark[];

/** The symbols put down, in order, the rule that forces each one, and the
 * cells that rule lights up. */
export const FILLS = [
  {
    x: 1,
    y: 1,
    v: "1",
    rule: "diff",
    cells: [
      [0, 1],
      [1, 1],
    ],
  },
  {
    x: 2,
    y: 0,
    v: "1",
    rule: "same",
    cells: [
      [2, 0],
      [3, 0],
    ],
  },
  {
    x: 1,
    y: 0,
    v: "0",
    rule: "three",
    cells: [
      [1, 0],
      [2, 0],
      [3, 0],
    ],
  },
  {
    x: 2,
    y: 1,
    v: "0",
    rule: "count",
    cells: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
  },
] as const satisfies readonly {
  x: number;
  y: number;
  v: string;
  rule: Rule;
  cells: readonly (readonly [number, number])[];
}[];

/** How many taps a fill takes: 1 for a circle, 2 for a square. */
export const tapsOf = (v: string) => (v === "0" ? 1 : 2);

/** The index of each fill's first tap. */
export const FIRST_TAP = FILLS.map((_, k) =>
  FILLS.slice(0, k).reduce((sum, f) => sum + tapsOf(f.v), 0),
);

/** Tap targets in order: one id per tap (a cell's second tap has its own
 * target, so a press never stays on from the first). */
export const TAPS = FILLS.flatMap((f) =>
  tapsOf(f.v) === 1 ? [`c${f.x}${f.y}`] : [`c${f.x}${f.y}`, `c${f.x}${f.y}b`],
);

/** One band per fill: lit from the glide to its cell until its symbol lands. */
export const BANDS: readonly Band[] = FILLS.map((f, k) => ({
  from: FIRST_TAP[k] ?? 0,
  to: (FIRST_TAP[k] ?? 0) + tapsOf(f.v) - 1,
}));

/** The small tag shown with each band. */
export const RULE_LABEL: Record<Locale, Record<Rule, string>> = {
  en: {
    diff: "× different",
    same: "= same",
    three: "No three alike",
    count: "Half each",
  },
  vi: {
    diff: "× khác nhau",
    same: "= giống nhau",
    three: "Không ba hình liền",
    count: "Mỗi hình một nửa",
  },
};

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Balance each row and column: no three alike, = same, × different.",
  vi: "Cân mỗi hàng, cột: không ba hình liền, = giống, × khác.",
};
