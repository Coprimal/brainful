import {
  type Dir,
  type Maze,
  parseMaze,
  startOf,
  step,
} from "../../../core/types/maze-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the maze guide: a made-up 5 x 3 maze, the moves of its
// one walk and the instruction. No DOM, no i18n runtime. The walk passes
// over the key, then through its door to the exit, never on a cell twice
// (the trace draws one stroke). The core parses the map and checks the
// walk, so the guide never shows a maze or a walk the game would refuse.
//   S . a # #
//   # # . # E
//   # # . . A

export const ROWS = ["S.a##", "##.#E", "##..A"];

/** The demo's maze (the test checks that the core accepts it). */
export const MAZE = parseMaze({ rows: ROWS }) as Maze;

/** Right to the key, down, right to the door, up onto the exit. */
export const MOVES = "RRDDRRU";

/** The cells walked: the start, then one cell per move (until a refusal). */
export function walkCells(maze: Maze, moves: string): [number, number][] {
  let state = startOf(maze);
  const cell = (i: number): [number, number] => [
    i % maze.w,
    Math.floor(i / maze.w),
  ];
  const out = [cell(state.at)];
  for (const c of moves) {
    const r = step(maze, state, c as Dir);
    if (!("state" in r)) break;
    state = r.state;
    out.push(cell(state.at));
  }
  return out;
}

export const PATH = walkCells(MAZE, MOVES);

/** The index in PATH of the key's cell: the hand holds it once past there. */
export const KEY_AT = PATH.findIndex(
  ([x, y]) => (MAZE.key[y * MAZE.w + x] ?? -1) >= 0,
);

/** The instruction: how to walk, and what a key does. */
export const TEXT: DemoText = {
  en: "Swipe or use arrow keys to walk. Keys open matching doors.",
  vi: "Vuốt hay bấm mũi tên để đi. Chìa mở cửa cùng màu.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk one step", vi: "Đi một bước" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "Walk one step too", vi: "Cũng để đi một bước" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];
