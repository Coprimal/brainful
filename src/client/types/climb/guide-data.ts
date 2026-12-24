import type { Dir } from "../../../core/iso.ts";
import {
  type Board,
  type ClimbData,
  parseBoard,
  type State,
} from "../../../core/types/climb-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { statesOf } from "./logic.ts";

// The pure part of the Step Up guide: a made-up board (not a level) with the
// play of the hand, and the rules, each with a row of three cells. No DOM.

export const DATA: ClimbData = {
  ground: ["200", "000"],
  items: ["FS.", ".B."],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseBoard(DATA) as Board;

/** Round to the crate, push it against the edge, climb it, on to the flag. */
export const MOVES = "RDLLU";

/** `at`: the cell under the hand; `lean`: a step that can't be made. */
export type Frame = {
  state: State;
  dir: Dir;
  at: number;
  lean?: Dir;
  solved?: boolean;
  ms: number;
};

const framesOf = (): Frame[] => {
  const states = statesOf(BOARD, MOVES);
  const start = states[0] as State;
  const out: Frame[] = [
    { state: start, dir: "D", at: start.at, ms: 900 },
    // Two steps up is too high, which makes the crate a step.
    { state: start, dir: "L", at: BOARD.flag, lean: "L", ms: 1500 },
  ];
  for (const [i, dir] of [...MOVES].entries()) {
    const state = states[i + 1] as State;
    out.push({ state, dir: dir as Dir, at: state.at, ms: 900 });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Reach the flag. Push crates and use them as steps.",
  vi: "Hãy tới lá cờ. Đẩy thùng để làm bậc mà leo.",
};

/** A sign over cell `at`, `z` steps up, or an arrow from one to another. */
export type Sign =
  | { kind: "yes" | "no"; at: number; z: number }
  | { kind: "go"; from: [number, number]; to: [number, number] };

/** A rule and its picture: three cells in a row, the walker looks right. */
export type Rule = {
  text: DemoText;
  ground: string;
  /** Where the walker stands. */
  at: number;
  crate?: number;
  flag?: number;
  signs: readonly Sign[];
};

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "You can climb one step at a time, not two.",
      vi: "Mỗi lần chỉ leo được một bậc, không phải hai.",
    },
    ground: "102",
    at: 1,
    signs: [
      { kind: "yes", at: 0, z: 1 },
      { kind: "no", at: 2, z: 2 },
    ],
  },
  {
    text: {
      en: "You can go down from any height.",
      vi: "Đi xuống thì cao mấy cũng được.",
    },
    ground: "200",
    at: 0,
    signs: [{ kind: "go", from: [0.95, 2.3], to: [1.5, 0.5] }],
  },
  {
    text: {
      en: "A crate with room behind it is pushed.",
      vi: "Thùng còn chỗ trống phía sau thì bị đẩy đi.",
    },
    ground: "000",
    at: 0,
    crate: 1,
    signs: [{ kind: "go", from: [2.05, 0.5], to: [2.75, 0.5] }],
  },
  {
    text: {
      en: "At an edge or a block it stops, and you climb it.",
      vi: "Gặp mép bàn hay khối cao, thùng đứng yên: bạn leo lên.",
    },
    ground: "001",
    at: 0,
    crate: 1,
    signs: [{ kind: "go", from: [0.75, 1.1], to: [1.3, 1.75] }],
  },
  {
    text: {
      en: "It never goes onto the flag: there you climb it too.",
      vi: "Thùng không vào được ô cờ: bạn cũng leo lên.",
    },
    ground: "000",
    at: 0,
    crate: 1,
    flag: 2,
    signs: [{ kind: "go", from: [0.75, 1.1], to: [1.3, 1.75] }],
  },
  {
    text: {
      en: "Pushed over a drop, it falls and fills the hole.",
      vi: "Đẩy qua chỗ thấp, thùng rơi xuống và lấp hố.",
    },
    ground: "110",
    at: 0,
    crate: 1,
    signs: [{ kind: "go", from: [2.1, 1.7], to: [2.55, 0.5] }],
  },
];

/** The rule of the two turn buttons, which are its picture. */
export const TURN: DemoText = {
  en: "Turn the board to look behind high blocks.",
  vi: "Xoay bàn để nhìn phía sau các khối cao.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk, climb or push", vi: "Đi, leo hoặc đẩy" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "The same as the arrows", vi: "Giống các phím mũi tên" },
  },
  {
    keys: ["Q", "E"],
    text: {
      en: "Turn the board left or right",
      vi: "Xoay bàn sang trái, phải",
    },
  },
  {
    keys: ["R", "F"],
    text: { en: "Turn the board up or down", vi: "Xoay bàn lên, xuống" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];
