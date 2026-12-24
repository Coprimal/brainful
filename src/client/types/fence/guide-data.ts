import { type Board, parseRows } from "../../../core/types/fence-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import { blank, cycled, LINE, type Look, lookOf, type Marks } from "./logic.ts";

// The pure part of the fence guide: a made-up 2 x 2 board with half of its
// loop drawn, the sides tapped to close it (one of them wrong, then turned into
// a cross), one small board per rule, and the words. What the numbers say after each tap comes from the game's own logic.

export const BOARD = parseRows(["3.", "23"]) as Board;

/** Sides around cell i: 0 top, 1 right, 2 bottom, 3 left. */
const side = (i: number, k: number) => BOARD.around[i]?.[k] ?? 0;

/** Drawn from the start: the left border, and the top. */
const DRAWN = [side(0, 0), side(0, 3), side(2, 3)];
/** The sides tapped, in order. The second one makes a branch; tapped again it
 * is a cross. */
export const TAP_SIDES = [
  side(0, 1),
  side(1, 0),
  side(1, 0),
  side(3, 0),
  side(3, 1),
  side(3, 2),
  side(2, 2),
];
export const TAPS = TAP_SIDES.map((e) => `s${e}`);
/** The branch, then the cross, stand still long enough to see. */
export const RESTS: readonly Band[] = [
  { from: 1, to: 1, rest: 1000 },
  { from: 2, to: 2, rest: 700 },
];

/** The marks at the start and after each tap. */
export const STATES: Marks[] = [
  blank(BOARD).map((m, e) => (DRAWN.includes(e) ? LINE : m)),
];
for (const e of TAP_SIDES)
  STATES.push(cycled(STATES[STATES.length - 1] as Marks, e));

export const LOOKS: Look[] = STATES.map((m) => lookOf(BOARD, m));

/** How many taps make number `i` right for good. */
export const doneAfter = (i: number): number =>
  LOOKS.findIndex((_, n) => LOOKS.slice(n).every((l) => l.clues[i] === "done"));

/** The rules, each with a board of two cells, its lines and its crosses. */
export const RULES: readonly {
  board: Board;
  /** Its three upright sides are one side after each tap, not a board. */
  steps?: boolean;
  lines: readonly number[];
  crosses: readonly number[];
  text: DemoText;
}[] = [
  {
    // Around the left cell: its top, bottom and left.
    board: parseRows(["3."]) as Board,
    lines: [0, 2, 4],
    crosses: [],
    text: {
      en: "3 means three sides of that cell have a line.",
      vi: "Số 3 nghĩa là ba cạnh của ô đó có nét.",
    },
  },
  {
    // Side by side: nothing around the 0, three lines around the blank cell.
    board: parseRows(["0."]) as Board,
    lines: [1, 3, 6],
    crosses: [],
    text: {
      en: "0: no lines around it. No number: any number of lines.",
      vi: "Ô 0: không có nét. Ô trống: mấy nét cũng được.",
    },
  },
  {
    // The top line meets the middle one and goes on: a branch.
    board: parseRows([".."]) as Board,
    lines: [0, 1, 5],
    crosses: [],
    text: {
      en: "Three lines at one dot is wrong: the loop never forks.",
      vi: "Ba nét chung một chấm là sai: vòng không rẽ nhánh.",
    },
  },
  {
    board: parseRows([".."]) as Board,
    steps: true,
    lines: [4],
    crosses: [5],
    text: {
      en: "Tap a side to switch: line, ✕, empty.",
      vi: "Chạm vào một cạnh để đổi: nét, ✕, trống.",
    },
  },
  {
    board: parseRows(["0."]) as Board,
    lines: [],
    crosses: [0, 2, 4, 5],
    text: {
      en: '✕ is only your note for "no line", never needed.',
      vi: '✕ chỉ là ghi chú "không có nét", không dùng cũng được.',
    },
  },
];

/** The instruction: what to do, and the goal. */
export const TEXT: DemoText = {
  en: "Tap or drag between dots to draw one closed loop.",
  vi: "Chạm hoặc kéo giữa các chấm để vẽ một vòng kín.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: {
      en: "Mark the top, left, bottom, right side",
      vi: "Đánh dấu cạnh trên, trái, dưới, phải",
    },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last mark back", vi: "Hoàn tác lần đánh dấu cuối" },
  },
];
