import { type Board, parseRows } from "../../../core/types/fence-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { blank, cycled, LINE, type Look, lookOf, type Marks } from "./logic.ts";

// The pure part of the fence guide: a made-up 2 x 2 board with half of its
// loop drawn, the sides tapped to close it, one small board per rule, and the
// words. What the numbers say after each tap comes from the game's own logic.

export const BOARD = parseRows(["3.", "23"]) as Board;

/** Sides around cell i: 0 top, 1 right, 2 bottom, 3 left. */
const side = (i: number, k: number) => BOARD.around[i]?.[k] ?? 0;

/** Drawn from the start: the left border, and the top. */
const DRAWN = [side(0, 0), side(0, 3), side(2, 3)];
/** The sides tapped, in order. */
export const TAP_SIDES = [
  side(0, 1),
  side(3, 0),
  side(3, 1),
  side(3, 2),
  side(2, 2),
];
export const TAPS = TAP_SIDES.map((e) => `s${e}`);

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
    // The top line meets the middle one and goes on: a branch.
    board: parseRows([".."]) as Board,
    lines: [0, 1, 5],
    crosses: [],
    text: {
      en: "The line never splits or crosses itself.",
      vi: "Nét không được rẽ nhánh hay cắt nhau.",
    },
  },
  {
    board: parseRows(["0."]) as Board,
    lines: [],
    crosses: [0, 2, 4, 5],
    text: {
      en: "Tap again for ✕, a note: no line here.",
      vi: "Chạm lần nữa để ghi ✕: cạnh này không có nét.",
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
