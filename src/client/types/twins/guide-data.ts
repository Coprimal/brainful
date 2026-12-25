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

/** A press of the hand: the cell it taps; `isStuck`: nobody can go there. */
type Press = { dir: Dir; tap: number; isStuck?: boolean };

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

const framesOf = (board: Stage, presses: readonly Press[]): Frame[] => {
  const game = gameOf(board);
  let moves = "";
  const tap = presses[0]?.tap ?? 0;
  const out: Frame[] = [{ moves, state: game.start, dir: "D", tap, ms: 900 }];
  for (const press of presses) {
    if (!press.isStuck) moves += press.dir;
    const ms = press.isStuck ? 1500 : 1000;
    out.push({ ...press, moves, state: stateOf(game, moves), ms });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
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

const BASICS: readonly Rule[] = [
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
      en: "Any edge or wall holds one back. The other climbs on.",
      vi: "Mép bàn, tường nào cũng chặn được, để bạn kia leo lên.",
    },
    ground: "002",
    walkers: [
      { cell: 0, z: 0 },
      { cell: 1, z: 0 },
    ],
    signs: [{ kind: "go", from: [0.55, 1.15], to: [1.5, 1.1] }],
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
    signs: [{ kind: "go", from: [1.55, 2.1], to: [2.5, 2.1] }],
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
    signs: [{ kind: "go", from: [0.95, 2.4], to: [1.5, 0.15] }],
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

const TOWER: readonly Rule[] = [
  {
    text: {
      en: "One can't climb a tower of two: it is two steps up.",
      vi: "Một bạn không leo nổi tháp hai bạn: cao tới hai bậc.",
    },
    ground: "000",
    walkers: [
      { cell: 1, z: 0 },
      { cell: 2, z: 0 },
      { cell: 2, z: 1 },
    ],
    signs: [{ kind: "no", at: 1.4, z: 1.5 }],
  },
  {
    text: {
      en: "A tower of two climbs onto one who is held back.",
      vi: "Tháp hai bạn leo được lên đầu bạn đang bị chặn.",
    },
    ground: "002",
    walkers: [
      { cell: 0, z: 0 },
      { cell: 0, z: 1 },
      { cell: 1, z: 0 },
    ],
    signs: [{ kind: "go", from: [0.55, 2.1], to: [1.5, 1.1] }],
  },
];

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  /** A made-up board, which the core accepts (tested). */
  data: { ground: string[]; items: string[] };
  board: Stage;
  frames: readonly Frame[];
  /** The instruction: one short sentence under the demo. */
  text: DemoText;
  rules: readonly Rule[];
};

const lesson = ({
  presses,
  ...rest
}: Omit<Lesson, "board" | "frames"> & {
  presses: readonly Press[];
}): Lesson => {
  const board = parseStage(rest.data) as Stage;
  return { ...rest, board, frames: framesOf(board, presses) };
};

/** The second one is for levels with three walkers. */
export const LESSONS: readonly Lesson[] = [
  lesson({
    name: { en: "Basics", vi: "Cơ bản" },
    data: { ground: ["2222", "0000"], items: ["...F", "SS.F"] },
    presses: [
      // Two steps up is too high for either, which makes a head the step.
      { dir: "U", tap: 1, isStuck: true },
      // To the edge, there one climbs the other, and on up from its head.
      { dir: "R", tap: 6 },
      { dir: "R", tap: 7 },
      { dir: "R", tap: 7 },
      { dir: "U", tap: 3 },
    ],
    text: {
      en: "One press moves everyone at once. Bring each one to a flag.",
      vi: "Cả nhóm luôn cùng đi. Đưa mỗi bạn tới một lá cờ.",
    },
    rules: BASICS,
  }),
  lesson({
    name: { en: "Tower of three", vi: "Tháp ba bạn" },
    data: { ground: ["030", "200"], items: ["FSS", "FFS"] },
    presses: [
      { dir: "D", tap: 5 },
      // Two at the edge, one beside them: too high for the one.
      { dir: "R", tap: 5, isStuck: true },
      // The other way the wall holds the one, and the two climb on.
      { dir: "L", tap: 4 },
      { dir: "U", tap: 1 },
      { dir: "L", tap: 0 },
    ],
    text: {
      en: "The tower of two climbs the third one, not the reverse.",
      vi: "Tháp hai bạn leo lên bạn thứ ba, không phải ngược lại.",
    },
    rules: TOWER,
  }),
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
