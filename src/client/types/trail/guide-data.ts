import type { TrailData } from "../../../core/types/trail-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the trail guide: a made-up 3x3 board, the moves of its one
// walk and the instruction. No DOM, no i18n runtime. The path is built by
// applying moves from the first clue and is checked by the core rule, so the
// guide never draws a walk the game would refuse.

/** 3x3, clues 1 at the top left, 2 in the middle of the left edge, 3 at the end. */
export const LEVEL: TrailData = {
  w: 3,
  h: 3,
  clues: [
    { x: 0, y: 0, n: 1 },
    { x: 0, y: 1, n: 2 },
    { x: 2, y: 2, n: 3 },
  ],
};

type Move = "r" | "l" | "u" | "d";

/** A snake: right, right, down, left, left, down, right, right. */
export const MOVES: Move[] = ["r", "r", "d", "l", "l", "d", "r", "r"];

const STEP: Record<Move, [number, number]> = {
  r: [1, 0],
  l: [-1, 0],
  u: [0, -1],
  d: [0, 1],
};

/** The cells visited: the clue 1 cell, then one cell per move. */
export function buildPath(data: TrailData, moves: Move[]): [number, number][] {
  const one = data.clues.find((c) => c.n === 1);
  const path: [number, number][] = [[one?.x ?? 0, one?.y ?? 0]];
  for (const m of moves) {
    const [x, y] = path[path.length - 1] as [number, number];
    const [dx, dy] = STEP[m];
    path.push([x + dx, y + dy]);
  }
  return path;
}

export const PATH = buildPath(LEVEL, MOVES);

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Connect the numbers in order and fill every cell.",
  vi: "Nối các số theo thứ tự và đi qua mọi ô.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Extend the path from its end", vi: "Đi tiếp đường từ ô cuối" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Add the selected cell to the path",
      vi: "Thêm ô đang chọn vào đường",
    },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last cell back", vi: "Lùi lại một ô" },
  },
];
