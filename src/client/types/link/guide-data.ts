import type { Line, LinkData } from "../../../core/types/link-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the link guide: a small made-up board the hand plays to
// the end, the rules, each with a strip, and the keys. No DOM, no i18n runtime.

/** A board with its lines, one per pair. */
export type Drawn = { d: LinkData; lines: readonly Line[] };

/** A line per pair, its dots at the ends, on a w x h board. */
const drawn = (w: number, h: number, lines: Line[]): Drawn => ({
  d: {
    w,
    h,
    pairs: lines.map((line) => {
      const [a, b] = [line[0] ?? [0, 0], line[line.length - 1] ?? [0, 0]];
      return { a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] } };
    }),
  },
  lines,
});

/** Smaller than any level, one answer; the hand draws its lines in order. */
export const DEMO: Drawn = drawn(3, 3, [
  [
    [0, 0],
    [0, 1],
    [0, 2],
  ],
  [
    [1, 0],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
  [
    [1, 1],
    [1, 2],
  ],
]);

/** The cells the hand passes, the pair of each, and where a line starts. */
export const CELLS = DEMO.lines.flat();
export const PAIR_OF = DEMO.lines.flatMap((line, i) => line.map(() => i));
export const STARTS = PAIR_OF.flatMap((p, i) =>
  i > 0 && PAIR_OF[i - 1] !== p ? [i] : [],
);

const JOIN = drawn(4, 1, [
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
]);
/** One pair straight across, the other round it: the same dots twice. */
const LEFT: Line = [
  [0, 0],
  [0, 1],
];
const FULL = drawn(4, 2, [
  LEFT,
  [
    [1, 1],
    [1, 0],
    [2, 0],
    [3, 0],
    [3, 1],
    [2, 1],
  ],
]);
const GAPS: Drawn = {
  d: FULL.d,
  lines: [
    LEFT,
    [
      [1, 1],
      [2, 1],
    ],
  ],
};

export type Rule = { text: DemoText; strips: readonly Drawn[] };

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "Join the two dots of each pair, never diagonally",
      vi: "Nối hai chấm của mỗi cặp, không đi chéo",
    },
    strips: [JOIN],
  },
  {
    text: {
      en: "Every cell must be used: go round if cells are left",
      vi: "Phải đi qua mọi ô: còn ô trống thì đi vòng",
    },
    strips: [GAPS, FULL],
  },
];

/** The instruction under the demo. */
export const TEXT: DemoText = {
  en: "Drag from dot to dot. A line drawn over another cuts it.",
  vi: "Kéo từ chấm đến chấm. Vẽ đè sẽ cắt đường kia.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move, or draw the line", vi: "Di chuyển, hoặc vẽ đường" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Take up a line, or let go", vi: "Cầm đường lên, hoặc thả ra" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take back the last line", vi: "Bỏ đường vừa vẽ" },
  },
];
