import {
  type Allowed,
  parseRoom,
  type Room,
  type RoomData,
} from "../../../core/room.ts";
import {
  gameOf,
  type Hall,
  hallOf,
  type State,
} from "../../../core/types/lift-sim.ts";
import {
  CRATE_RULES,
  type CrateRule,
  type Frame,
  framesOf,
  type Press,
  SHOVE,
} from "../../help/crates.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the Lifts guide: a tab for the lifts and one for walking and
// pushing, each with a made-up board (not a level), the play of the hand, and
// the rules, each with a row of cells. No DOM.

/** A rule and its picture. `held`: a crate stands on these cells as well. */
export type Rule = CrateRule & { held?: readonly number[]; up?: number };

/** The rule's row as a board to draw. */
export function pictureOf(rule: Rule): { hall: Hall; state: State } {
  const { ground, items, at, held = [], up = 1 } = rule;
  const hall = hallOf(
    {
      w: ground.length,
      h: 1,
      ground: [...ground].map(Number),
      items: [...items],
      start: at,
      flag: items.indexOf("F"),
    },
    up,
  );
  const crates = held.map((cell) => ({ cell, z: hall.ground[cell] ?? 0 }));
  return { hall, state: { at, crates: [...hall.crates, ...crates] } };
}

const LIFTS: readonly Rule[] = [
  {
    text: {
      en: "On a plate you hold up the lifts with its sign.",
      vi: "Đứng trên nút thì các bệ cùng dấu được nâng lên.",
    },
    ground: "000",
    items: "p.P",
    at: 0,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "Step off the plate, and they sink again.",
      vi: "Rời khỏi nút thì các bệ lại hạ xuống.",
    },
    ground: "000",
    items: "p.P",
    at: 1,
    dir: "R",
    signs: [{ kind: "move", from: [2.5, 1.35], to: [2.5, 0.35] }],
  },
  {
    text: {
      en: "A crate on the plate holds them up for you.",
      vi: "Thùng đè lên nút sẽ giữ các bệ ở trên cao.",
    },
    ground: "000",
    items: "p.P",
    held: [0],
    at: 1,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "A lift takes along all that stands on it.",
      vi: "Bệ nâng mang theo mọi thứ đang đứng trên nó.",
    },
    ground: "000",
    items: "p.P",
    held: [0],
    at: 2,
    dir: "L",
    signs: [{ kind: "go", from: [1.35, 0.1], to: [1.9, 1.5] }],
  },
  {
    text: {
      en: "First you step, then the lifts move, you with them.",
      vi: "Bạn bước xong thì bệ mới chạy, mang theo cả bạn.",
    },
    ground: "00",
    items: "pP",
    at: 1,
    dir: "R",
    signs: [{ kind: "go", from: [0.4, 0.5], to: [1.3, 1.3] }],
  },
];

/** What only a level with both colors can bring. */
const COLORS: Rule = {
  text: {
    en: "Each plate moves the lifts with its own sign only.",
    vi: "Mỗi nút chỉ điều khiển các bệ có cùng dấu với nó.",
  },
  ground: "0000",
  items: "pPQq",
  at: 3,
  dir: "L",
  signs: [],
};

/** And one whose lifts go up two steps. */
const HIGH: Rule = {
  text: {
    en: "Here the lifts go up two steps at once.",
    vi: "Ở màn này các bệ nâng lên hẳn hai bậc.",
  },
  ground: "000",
  items: "p.P",
  up: 2,
  at: 0,
  dir: "R",
  signs: [],
};

const PARTS: Allowed = { B: [1, 1], p: [0, 1], P: [0, 1] };

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  /** A made-up board. */
  board: Hall;
  frames: readonly Frame<State>[];
  /** The instruction: one short sentence under the demo. */
  text: DemoText;
  rules: readonly Rule[];
};

const HOLD = {
  name: { en: "Lifts", vi: "Bệ nâng" },
  data: { ground: ["0002", "0000"], items: ["..PF", "pB.S"] },
  presses: [
    // Two steps up is too high: it takes the lift in between.
    { letter: "U", tap: 3, z: 2, isStuck: true },
    { letter: "L", tap: 6, z: 0 },
    { letter: "L", tap: 5, z: 0 },
    { letter: "U", tap: 1, z: 0 },
    { letter: "R", tap: 2, z: 1 },
    { letter: "R", tap: 3, z: 2 },
  ],
  text: {
    en: "While something stands on a plate, its lifts are up.",
    vi: "Khi có vật đè lên nút, các bệ của nó nâng lên.",
  },
};

const lesson = (
  {
    data,
    presses,
    ...rest
  }: Omit<Lesson, "board" | "frames" | "rules"> & {
    data: RoomData;
    presses: readonly Press[];
  },
  rules: readonly Rule[],
): Lesson => {
  // The one on crates has neither plates nor lifts.
  const board = hallOf(parseRoom(data, PARTS) as Room, 1);
  return { ...rest, board, frames: framesOf(gameOf(board), presses), rules };
};

/** What the guide of a level with so many colors and steps shows. */
export const lessonsOf = (colors: number, up: number): Lesson[] => [
  lesson(HOLD, [
    ...LIFTS,
    ...(colors > 1 ? [COLORS] : []),
    ...(up > 1 ? [HIGH] : []),
  ]),
  lesson(SHOVE, CRATE_RULES),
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
    text: { en: "Take your last move back", vi: "Lùi lại một bước" },
  },
];
