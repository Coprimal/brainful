import { type Board, isSolved } from "../../../core/types/slide-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { boardAfter, runTo, type Turn } from "./logic.ts";

// The pure part of the sliding tiles guide: a made-up 3 x 3 board, the taps
// that solve it, the rules in words with a tiny row each. The game's own logic
// slides the tiles, so the guide never shows a play the game would refuse.

export const W = 3;
export const START: Board = [2, 0, 3, 1, 5, 6, 4, 7, 8];

/** The cells tapped, in order: one tile, then two runs of two. */
export const TAP_CELLS: readonly number[] = [0, 6, 8];
export const TAPS = TAP_CELLS.map((c) => `t${c}`);

/** The board at the start and after each tap, and the tiles each tap slid. */
export const STATES: Board[] = [START];
export const TURNS: Turn[] = [];
for (const c of TAP_CELLS) {
  const board = STATES[STATES.length - 1] ?? START;
  const turn = runTo(board, W, c);
  TURNS.push(turn);
  STATES.push(boardAfter(board, W, turn));
}
export const ENDS_SOLVED = isSolved(STATES[STATES.length - 1] ?? START);

/** The two rules, each with a row of three cells; `home` tiles are tinted. */
export const RULES: readonly {
  row: readonly number[];
  home: readonly number[];
  tap?: number;
  text: DemoText;
}[] = [
  {
    row: [0, 5, 2],
    home: [],
    tap: 2,
    text: {
      en: "Tap a tile further away: all up to it slide.",
      vi: "Chạm ô ở xa hơn: cả dãy cùng trượt theo.",
    },
  },
  {
    row: [1, 2, 6],
    home: [1, 2],
    text: {
      en: "A colored tile is already in its place.",
      vi: "Ô đổi màu là ô đã nằm đúng chỗ.",
    },
  },
];

/** The instruction: what a tap does, and the goal. */
export const TEXT: DemoText = {
  en: "Tap tiles to slide them into the gap. Put them in order.",
  vi: "Chạm để trượt ô vào chỗ trống. Xếp đúng thứ tự.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Slide a tile that way", vi: "Trượt một ô theo hướng đó" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "Slide a tile too", vi: "Cũng để trượt ô" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last slide back", vi: "Hoàn tác lần trượt cuối" },
  },
];
