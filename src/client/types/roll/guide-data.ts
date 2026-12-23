import {
  type Board,
  type Dir,
  FIRST,
  parseBoard,
  type State,
  startOf,
  step,
  turn,
} from "../../../core/types/roll-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the die's guide: a made-up 3 x 2 board, the rolls that
// solve it, the rules in words with a tiny picture each, and the instruction.
// The core makes the rolls, so the guide never shows a die the game would not.
// The other two ways to the mark bring up 2 and 5.
//   S _ _
//   _ _ 6

export const ROWS = ["S..", "..6"];

/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseBoard({ rows: ROWS }) as Board;

export const MOVES = "RDR";

/** The state at the start and after each roll. */
export const STATES: State[] = [startOf(BOARD)];
for (const c of MOVES) {
  const next = step(BOARD, STATES[STATES.length - 1] as State, c as Dir);
  if (!next) break;
  STATES.push(next);
}

/** The cells rolled over, one per state. */
export const PATH = STATES.map((s): [number, number] => [
  s.at % BOARD.w,
  Math.floor(s.at / BOARD.w),
]);

/** The die before and after one roll to the right: its left side comes up. */
export const BEFORE = FIRST;
export const AFTER = turn(FIRST, "R");

export type RuleId = "roll" | "match" | "seven" | "dark";

export const RULES: readonly { id: RuleId; text: DemoText }[] = [
  {
    id: "roll",
    text: {
      en: "Roll right, and the left side comes up on top.",
      vi: "Lăn sang phải thì mặt bên trái lật lên trên.",
    },
  },
  {
    id: "match",
    text: {
      en: "A mark counts only with its own number on top.",
      vi: "Ô đánh dấu chỉ được tính khi mặt trên đúng số đó.",
    },
  },
  {
    id: "seven",
    text: {
      en: "Opposite sides add up to 7, the hidden one too.",
      vi: "Hai mặt đối nhau cộng lại bằng 7, kể cả mặt dưới.",
    },
  },
  {
    id: "dark",
    text: {
      en: "The die cannot roll onto a dark cell.",
      vi: "Xúc xắc không lăn vào ô tối được.",
    },
  },
];

export const TEXT: DemoText = {
  en: "Roll onto every mark, its number on top.",
  vi: "Lăn vào mọi ô đánh dấu, đúng số ở mặt trên.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Roll one cell", vi: "Lăn một ô" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "Roll too", vi: "Cũng để lăn" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last roll back", vi: "Lùi lại một lần lăn" },
  },
];
