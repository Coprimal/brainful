import type { Gem } from "../../../core/types/gems-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";
import { cycle, EMPTY, GEM } from "./logic.ts";

// The pure part of the gems guide: the four rules, one row each, every row a
// tiny board of the game's cells and a short caption. Each board shows its
// own rule alone: the rule board has no colors, the color board's last gem is
// decided by its colors, the touch board's wrong gem breaks only "touch". The
// hand taps as the game cycles (empty, dot, gem), so a gem takes two taps;
// a gem that breaks a rule shows red and a third tap clears it. No DOM, no
// i18n runtime.

export type Rule = "rowcol" | "region" | "touch" | "taps";

export type Strip = {
  rule: Rule;
  w: number;
  h: number;
  /** Color regions, a letter per cell (rows); none: plain cells. */
  regions?: readonly string[];
  /** Gems already on the board, [x, y]. */
  givens: readonly Gem[];
  /** The hand's taps in order, [x, y]; the taps on one cell come together. */
  taps: readonly Gem[];
};

export const STRIPS = [
  {
    rule: "rowcol",
    w: 4,
    h: 4,
    givens: [
      [1, 0],
      [3, 1],
      [0, 2],
    ],
    taps: [
      [2, 3],
      [2, 3],
    ],
  },
  {
    rule: "region",
    w: 4,
    h: 2,
    regions: ["AAAB", "AAAB"],
    givens: [[0, 0]],
    taps: [
      [3, 1],
      [3, 1],
    ],
  },
  {
    rule: "touch",
    w: 4,
    h: 2,
    givens: [[0, 0]],
    taps: [
      [1, 1],
      [1, 1],
      [1, 1],
      [2, 1],
      [2, 1],
    ],
  },
  {
    rule: "taps",
    w: 2,
    h: 1,
    givens: [],
    taps: [
      [0, 0],
      [1, 0],
      [1, 0],
    ],
  },
] as const satisfies readonly Strip[];

/** Whether two gems break a rule: the same row, column or region, or touching. */
export function clashIn(strip: Strip, [ax, ay]: Gem, [bx, by]: Gem): boolean {
  if (ax === bx || ay === by) return true;
  if (Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1) return true;
  const r = strip.regions;
  return r !== undefined && r[ay]?.[ax] === r[by]?.[bx];
}

/** One tap's outcome. */
export type Step = {
  x: number;
  y: number;
  /** The cell after the tap: `.`, `x` (dot) or `G` (gem). */
  v: string;
  /** No later tap on this cell: the mark stays (else it shows until the
   * next tap). */
  stays: boolean;
  /** The gems ("x,y") that break a rule after this tap. */
  bad: readonly string[];
  /** Every gem on the board after this tap. */
  gems: readonly Gem[];
};

/** The strip's taps, played as the game cycles each cell. */
export function stepsOf(strip: Strip): Step[] {
  const cells = new Map<string, string>(
    strip.givens.map(([x, y]) => [`${x},${y}`, GEM]),
  );
  return strip.taps.map(([x, y], j) => {
    const k = `${x},${y}`;
    const v = cycle(cells.get(k) ?? EMPTY);
    cells.set(k, v);
    const gems = [...cells]
      .filter(([, m]) => m === GEM)
      .map(([c]) => c.split(",").map(Number) as Gem);
    const bad = new Set<string>();
    for (const a of gems)
      for (const b of gems)
        if (a !== b && clashIn(strip, a, b)) bad.add(`${a[0]},${a[1]}`);
    const stays = !strip.taps
      .slice(j + 1)
      .some(([tx, ty]) => tx === x && ty === y);
    return { x, y, v, stays, bad: [...bad], gems };
  });
}

/** The index of each row's first tap. */
export const FIRST_TAP = STRIPS.map((_, k) =>
  STRIPS.slice(0, k).reduce((sum, s) => sum + s.taps.length, 0),
);

/** Tap targets in order: one id per tap (a second tap on a cell has its own
 * target, so a press never stays on from the first). */
export const TAPS = STRIPS.flatMap((s, k) =>
  s.taps.map((_, j) => `r${k}t${j}`),
);

/** One band per row: lit from the glide to its first cell until its last
 * mark lands. */
export const BANDS: readonly Band[] = STRIPS.map((s, k) => ({
  from: FIRST_TAP[k] ?? 0,
  to: (FIRST_TAP[k] ?? 0) + s.taps.length - 1,
}));

/** Each rule in a few words, next to its board. */
export const RULE_TEXT: Record<Locale, Record<Rule, string>> = {
  en: {
    rowcol: "One gem in each row and each column",
    region: "One gem in each color region",
    touch: "Gems never touch, not even diagonally",
    taps: "Tap once for a dot (no gem), twice for a gem",
  },
  vi: {
    rowcol: "Mỗi hàng và mỗi cột có một viên ngọc",
    region: "Mỗi vùng màu có một viên ngọc",
    touch: "Các viên ngọc không chạm nhau, kể cả chéo",
    taps: "Chạm một lần: dấu chấm (không có ngọc), hai lần: ngọc",
  },
};

/** The instruction under the demo: how to play a cell. */
export const TEXT: DemoText = {
  en: "Tap a cell to switch: empty, dot, gem; drag to mark dots.",
  vi: "Chạm ô để đổi: trống, chấm, ngọc; kéo để chấm nhiều ô.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Switch: empty, dot, gem", vi: "Đổi: trống, chấm, ngọc" },
  },
  {
    keys: ["G", "1"],
    text: { en: "Gem", vi: "Ngọc" },
  },
  {
    keys: ["X", "."],
    text: { en: "Dot", vi: "Chấm" },
  },
  {
    keys: ["Backspace", "0"],
    text: { en: "Clear the cell", vi: "Xoá ô" },
  },
];
