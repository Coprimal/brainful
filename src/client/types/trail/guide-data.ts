import type { TrailData } from "../../../core/types/trail-sim.ts";
import type { DemoText } from "../../help/script.ts";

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
