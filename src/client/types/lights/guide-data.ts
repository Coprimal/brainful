import { tap } from "../../../core/types/lights-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";

// The pure part of the lanterns guide: the two rules, one row each, every
// row a tiny board of the game's lanterns (all dark at first) and a short
// caption. The "flip" row's hand taps the centre of a 3 x 3 board and the
// plus lights up; the "match" row's board has its small goal beside it, and
// the hand's two taps match it (the second turns a lantern the first lit
// dark again). Taps are played with the game's own `tap`. No DOM, no i18n
// runtime.

export type Rule = "flip" | "match";

export type Row = {
  rule: Rule;
  w: number;
  h: number;
  /** The hand's taps, [x, y], in order. */
  taps: readonly (readonly [number, number])[];
  /** The board the taps make (`*` lit, `.` dark). */
  goal: readonly string[];
  /** Draw the goal beside the board. */
  showGoal: boolean;
};

export const ROWS = [
  {
    rule: "flip",
    w: 3,
    h: 3,
    taps: [[1, 1]],
    goal: [".*.", "***", ".*."],
    showGoal: false,
  },
  {
    rule: "match",
    w: 3,
    h: 2,
    taps: [
      [0, 0],
      [2, 0],
    ],
    goal: ["*.*", "*.*"],
    showGoal: true,
  },
] as const satisfies readonly Row[];

/** The row's board after each tap (lit lanterns, row-major), from all dark. */
export function boardsOf(row: Row): boolean[][] {
  let board = new Array<boolean>(row.w * row.h).fill(false);
  return row.taps.map(([x, y]) => {
    board = tap(board, row.w, row.h, y * row.w + x);
    return board;
  });
}

/**
 * A run of taps during which lantern `i` is lit: from the landing of local
 * tap `from` until the landing of tap `until` (none: to the end).
 */
export type Span = { i: number; from: number; until?: number };

/** Every lit span of the row's lanterns, lantern by lantern. */
export function spansOf(row: Row): Span[] {
  const boards = boardsOf(row);
  const out: Span[] = [];
  for (let i = 0; i < row.w * row.h; i++) {
    let open: Span | null = null;
    boards.forEach((b, j) => {
      if (b[i] && !open) {
        open = { i, from: j };
        out.push(open);
      } else if (!b[i] && open) {
        open.until = j;
        open = null;
      }
    });
  }
  return out;
}

/** The index of each row's first tap. */
export const FIRST_TAP = ROWS.map((_, k) =>
  ROWS.slice(0, k).reduce((sum, r) => sum + r.taps.length, 0),
);

/** Tap targets in order: one id per tap. */
export const TAPS: readonly string[] = ROWS.flatMap((r, k) =>
  r.taps.map((_, j) => `r${k}t${j}`),
);

/** One band per row: lit from the glide to its first lantern until its last
 * tap lands. */
export const BANDS: readonly Band[] = ROWS.map((r, k) => ({
  from: FIRST_TAP[k] ?? 0,
  to: (FIRST_TAP[k] ?? 0) + r.taps.length - 1,
}));

/** Each rule in a few words, next to its board. */
export const RULE_TEXT: Record<Locale, Record<Rule, string>> = {
  en: {
    flip: "A tap flips a lantern and its four neighbours",
    match: "Light the board to match the goal",
  },
  vi: {
    flip: "Mỗi lần chạm đổi đèn đó và bốn đèn kề bên",
    match: "Bật tắt đèn cho giống hình mục tiêu",
  },
};

/** The instruction under the demo: how to play a lantern. */
export const TEXT: DemoText = {
  en: "Tap a lantern to flip it and its neighbours.",
  vi: "Chạm vào đèn để đổi nó và các đèn kề bên.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between lanterns", vi: "Di chuyển giữa các đèn" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Flip the lantern", vi: "Đổi đèn" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last tap back", vi: "Lùi lại lần chạm cuối" },
  },
];
