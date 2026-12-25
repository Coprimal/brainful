import type { Dir } from "../../../core/iso.ts";
import type { Room } from "../../../core/room.ts";
import {
  gameOf,
  type Loft,
  loftOf,
  parseLoft,
  type State,
} from "../../../core/types/bubble-sim.ts";
import { stateOf } from "../../board/room.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";

// The pure part of the Bubbles guide: a tab for the bubble and one for walking
// and pushing, each with a made-up board (not a level), the play of the hand,
// and the rules, each with a row of cells. No DOM.

/** A press of the hand on cell `tap`, `z` steps up; `isStuck`: it does nothing. */
type Press = { letter: string; tap: number; z: number; isStuck?: boolean };

export type Frame = Omit<Press, "letter"> & {
  state: State;
  moves: string;
  /** What the player can't do. */
  stuck?: string;
  solved?: boolean;
  ms: number;
};

const framesOf = (board: Loft, presses: readonly Press[]): Frame[] => {
  const game = gameOf(board);
  const [first] = presses;
  let moves = "";
  let state = game.start;
  const { tap, z } = first ?? { tap: 0, z: 0 };
  const out: Frame[] = [{ moves, state, tap, z, ms: 900 }];
  for (const { letter, ...press } of presses) {
    if (press.isStuck) {
      out.push({ ...press, moves, state, stuck: letter, ms: 1500 });
      continue;
    }
    moves += letter;
    state = stateOf(game, moves);
    out.push({ ...press, moves, state, ms: 1000 });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

/** A rule and its picture: cells in a row. */
export type Rule = {
  text: DemoText;
  ground: string;
  /** `B` and `F`, as in a level. */
  items: string;
  /** This crate is in the bubble, `lift` steps over its floor (1). */
  up?: number;
  lift?: number;
  /** Another crate stands on the first one. */
  isStacked?: boolean;
  /** Where the walker is, and the way it looks. */
  at: number;
  dir: Dir;
  signs: readonly Sign[];
};

/** The rule's row as a board to draw. */
export function pictureOf(rule: Rule): { loft: Loft; state: State } {
  const { ground, items, up = -1, lift = 1, isStacked, at } = rule;
  const room: Room = {
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...items],
    start: at,
    flag: items.indexOf("F"),
  };
  const loft = loftOf(room);
  const [low] = loft.crates;
  if (isStacked && low) loft.crates.push({ cell: low.cell, z: low.z + 1 });
  const crates = loft.crates.map((c, n) =>
    n === up ? { ...c, z: c.z + lift } : c,
  );
  return { loft, state: { at, crates, up } };
}

const RIDE: Rule = {
  text: {
    en: "Stand on a crate and you go up and down with it.",
    vi: "Đứng trên thùng thì bạn lên xuống cùng với nó.",
  },
  ground: "000",
  items: ".B.",
  up: 0,
  at: 1,
  dir: "R",
  signs: [],
};

const BUBBLE: readonly Rule[] = [
  RIDE,
  {
    text: {
      en: "In its bubble a crate keeps its height, even over a pit.",
      vi: "Có bong bóng, thùng giữ nguyên độ cao, qua được hố.",
    },
    ground: "2100",
    items: "..B.",
    up: 0,
    lift: 2,
    at: 0,
    dir: "R",
    signs: [{ kind: "move", from: [3.05, 2.5], to: [3.8, 2.5] }],
  },
  {
    text: {
      en: "Crate beside you: tap its top to walk, its side to lift.",
      vi: "Thùng kế bên: nhấn mặt trên đẩy hoặc leo, mặt bên nâng.",
    },
    ground: "000",
    items: ".B.",
    at: 0,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "A burst sign on its side: tap there to pop the bubble.",
      vi: "Mặt bên in dấu vỡ: nhấn vào đó thì thùng rơi.",
    },
    ground: "100",
    items: ".B.",
    up: 0,
    at: 0,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "Nobody can walk under a crate in the air.",
      vi: "Không ai đi qua được bên dưới thùng đang lơ lửng.",
    },
    ground: "000",
    items: ".B.",
    up: 0,
    at: 0,
    dir: "R",
    signs: [{ kind: "no", at: 1, z: 0.45 }],
  },
];

/** What only two crates can bring. */
const SEVERAL: readonly Rule[] = [
  {
    text: {
      en: "There is only one bubble. A new one pops the last.",
      vi: "Chỉ có một bong bóng. Thổi cái mới thì cái cũ vỡ.",
    },
    ground: "0000",
    items: "B..B",
    up: 1,
    at: 2,
    dir: "D",
    signs: [{ kind: "move", from: [0.5, 2.3], to: [0.5, 1.2] }],
  },
  {
    text: {
      en: "No sign: another crate holds it, it can't rise or drop.",
      vi: "Không có hình: bị thùng khác đè, không lên xuống được.",
    },
    ground: "000",
    items: "..B",
    isStacked: true,
    at: 0,
    dir: "R",
    signs: [{ kind: "no", at: 2, z: 0.5 }],
  },
];

const CRATES: readonly Rule[] = [
  {
    text: {
      en: "Arrow on top: a tap pushes it, you can't climb it.",
      vi: "Có mũi tên: nhấn là đẩy thùng, lúc này không leo được.",
    },
    ground: "000",
    items: ".B.",
    at: 0,
    dir: "R",
    signs: [{ kind: "move", from: [2.05, 0.5], to: [2.75, 0.5] }],
  },
  {
    text: {
      en: "No arrow, at an edge or a block: you climb it.",
      vi: "Không có mũi tên (mép bàn, khối cao): bạn leo lên.",
    },
    ground: "001",
    items: ".B.",
    at: 0,
    dir: "R",
    signs: [{ kind: "go", from: [0.55, 1.15], to: [1.5, 1.1] }],
  },
  {
    text: {
      en: "Pushed over a drop, it falls and fills the hole.",
      vi: "Đẩy qua chỗ thấp, thùng rơi xuống và lấp hố.",
    },
    ground: "110",
    items: ".B.",
    at: 0,
    dir: "R",
    signs: [{ kind: "move", from: [2.1, 1.7], to: [2.55, 0.5] }],
  },
  {
    text: {
      en: "It never goes onto the flag: there you climb it too.",
      vi: "Thùng không vào được ô cờ: bạn cũng leo lên.",
    },
    ground: "000",
    items: ".BF",
    at: 0,
    dir: "R",
    signs: [{ kind: "go", from: [0.55, 1.15], to: [1.5, 1.1] }],
  },
  {
    text: {
      en: "You climb one step at most, but go down any height.",
      vi: "Chỉ leo được một bậc, nhưng xuống cao mấy cũng được.",
    },
    ground: "201",
    items: "...",
    at: 1,
    dir: "R",
    signs: [
      { kind: "no", at: 0, z: 2 },
      { kind: "yes", at: 2, z: 1 },
    ],
  },
];

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  /** A made-up board, which the core accepts (tested). */
  data: { ground: string[]; items: string[] };
  board: Loft;
  frames: readonly Frame[];
  /** The instruction: one short sentence under the demo. */
  text: DemoText;
  rules: readonly Rule[];
};

const RISE = {
  name: { en: "Bubble", vi: "Bong bóng" },
  data: { ground: ["0003", "0000"], items: ["...F", ".S.B"] },
  presses: [
    { letter: "R", tap: 6, z: 0 },
    { letter: "R", tap: 7, z: 1 },
    // Two steps up: the crate has to rise first.
    { letter: "U", tap: 3, z: 3, isStuck: true },
    { letter: "1", tap: 7, z: 1 },
    { letter: "U", tap: 3, z: 3 },
  ],
  text: {
    en: "Tap a crate: a bubble lifts it one step. Tap again: pop.",
    vi: "Nhấn thùng: bong bóng nâng nó một bậc. Nhấn nữa: rơi.",
  },
};

const SHOVE = {
  name: { en: "Crates", vi: "Thùng" },
  data: { ground: ["0002", "0000"], items: ["..SF", "..B."] },
  presses: [
    // Two steps up is too high, which makes the crate a step.
    { letter: "R", tap: 3, z: 2, isStuck: true },
    { letter: "L", tap: 1, z: 0 },
    { letter: "D", tap: 5, z: 0 },
    { letter: "R", tap: 6, z: 0 },
    { letter: "R", tap: 7, z: 1 },
    { letter: "U", tap: 3, z: 2 },
  ],
  text: {
    en: "Walk into a crate to push it, or to climb it.",
    vi: "Đi vào thùng để đẩy nó, hoặc để leo lên nó.",
  },
};

const lesson = (
  {
    presses,
    ...rest
  }: Omit<Lesson, "board" | "frames" | "rules"> & {
    presses: readonly Press[];
  },
  rules: readonly Rule[],
): Lesson => {
  const board = parseLoft(rest.data) as Loft;
  return { ...rest, board, frames: framesOf(board, presses), rules };
};

/** What the guide of a level with so many crates shows. */
export const lessonsOf = (crates: number): Lesson[] => [
  lesson(RISE, crates > 1 ? [...BUBBLE, ...SEVERAL] : BUBBLE),
  lesson(SHOVE, CRATES),
];

/** The rule of the turn buttons, which are its picture. */
export const TURN_BOARD: DemoText = {
  en: "Turn the board to look behind high blocks.",
  vi: "Xoay bàn để nhìn phía sau các khối cao.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk one step, push a crate", vi: "Đi một bước, đẩy thùng" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "The same as the arrows", vi: "Giống các phím mũi tên" },
  },
  {
    keys: ["1", "2", "3"],
    text: {
      en: "Blow or pop that crate's bubble",
      vi: "Thổi hoặc làm vỡ bóng thùng đó",
    },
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
    text: { en: "Take the last move back", vi: "Lùi lại một bước" },
  },
];
