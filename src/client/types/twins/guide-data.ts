import type { Room } from "../../../core/room.ts";
import {
  type Dir,
  gameOf,
  parseStage,
  type Stage,
  type State,
  stageOf,
  type Walker,
} from "../../../core/types/twins-sim.ts";
import { stateOf } from "../../board/room.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";

// The pure part of the Twins guide: a made-up board (not a level) with the
// play of the hand, and the rules, each with a row of cells. No DOM.

export const DATA = {
  ground: ["2222", "0000"],
  items: ["...F", "SS.F"],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseStage(DATA) as Stage;

/** To the edge, there one climbs the other, and on up from its head. */
export const MOVES = "RRRU";
/** The cells the hand taps for them. */
const TAPS = [6, 7, 7, 3];

/** `tap`: the cell under the hand; `isStuck`: nobody can go there. */
export type Frame = {
  moves: string;
  state: State;
  dir: Dir;
  tap: number;
  isStuck?: boolean;
  solved?: boolean;
  ms: number;
};

const framesOf = (): Frame[] => {
  const game = gameOf(BOARD);
  const { start } = game;
  const out: Frame[] = [
    { moves: "", state: start, dir: "D", tap: 5, ms: 900 },
    // Two steps up is too high for either, which makes a head the step.
    { moves: "", state: start, dir: "U", tap: 1, isStuck: true, ms: 1500 },
  ];
  for (const [i, tap] of TAPS.entries()) {
    const moves = MOVES.slice(0, i + 1);
    const dir = MOVES[i] as Dir;
    out.push({ moves, state: stateOf(game, moves), dir, tap, ms: 1000 });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "One press moves everyone at once. Bring each one to a flag.",
  vi: "Cả nhóm luôn cùng đi. Đưa mỗi bạn tới một lá cờ.",
};

/** A rule and its picture: cells in a row, everyone looks right. */
export type Rule = {
  text: DemoText;
  ground: string;
  walkers: readonly Walker[];
  flags?: readonly number[];
  signs: readonly Sign[];
};

/** The rule's row as a board to draw. */
export function pictureOf({ ground, flags = [] }: Rule): Stage {
  const room: Room = {
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...ground].map((_, i) => (flags.includes(i) ? "F" : ".")),
    start: -1,
    flag: -1,
  };
  return stageOf(room);
}

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "Everyone goes the same way at the same time.",
      vi: "Cả nhóm luôn đi cùng một hướng, cùng một lúc.",
    },
    ground: "0000",
    walkers: [
      { cell: 0, z: 0 },
      { cell: 2, z: 0 },
    ],
    signs: [
      { kind: "go", from: [0.85, 0.4], to: [1.6, 0.4] },
      { kind: "go", from: [2.85, 0.4], to: [3.6, 0.4] },
    ],
  },
  {
    text: {
      en: "Each climbs one step at most. Who can't go stays put.",
      vi: "Mỗi bạn chỉ leo một bậc. Ai bị chặn thì đứng yên.",
    },
    ground: "102",
    walkers: [{ cell: 1, z: 0 }],
    signs: [
      { kind: "yes", at: 0, z: 1 },
      { kind: "no", at: 2, z: 2 },
    ],
  },
  {
    text: {
      en: "Climb onto a head to get one step higher.",
      vi: "Leo lên đầu nhau để lên cao thêm một bậc.",
    },
    ground: "002",
    walkers: [
      { cell: 1, z: 0 },
      { cell: 1, z: 1 },
    ],
    signs: [{ kind: "go", from: [1.7, 1.9], to: [2.4, 2.25] }],
  },
  {
    text: {
      en: "Whoever is below carries the one on top along.",
      vi: "Bạn ở dưới đi đâu, bạn trên đầu theo đó.",
    },
    ground: "000",
    walkers: [
      { cell: 0, z: 0 },
      { cell: 0, z: 1 },
    ],
    signs: [
      { kind: "go", from: [0.85, 0.5], to: [1.7, 0.5] },
      { kind: "go", from: [0.85, 1.5], to: [1.7, 1.5] },
    ],
  },
  {
    text: {
      en: "You can go down from any height.",
      vi: "Đi xuống thì cao mấy cũng được.",
    },
    ground: "200",
    walkers: [{ cell: 0, z: 2 }],
    signs: [{ kind: "go", from: [0.95, 2.3], to: [1.5, 0.5] }],
  },
  {
    text: {
      en: "Anyone may take any flag, but not from a head.",
      vi: "Ai vào cờ nào cũng được, trừ bạn đứng trên đầu.",
    },
    ground: "0000",
    walkers: [
      { cell: 0, z: 0 },
      { cell: 2, z: 0 },
      { cell: 2, z: 1 },
    ],
    flags: [0, 2],
    signs: [
      { kind: "yes", at: 0.9, z: 0.5 },
      { kind: "no", at: 2.9, z: 1.5 },
    ],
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
    text: { en: "Everyone goes one step", vi: "Cả nhóm đi một bước" },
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
