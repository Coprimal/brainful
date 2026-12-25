import {
  gameOf,
  parseYard,
  type State,
  type Yard,
  yardOf,
} from "../../../core/types/rewind-sim.ts";
import {
  CRATE_RULES,
  type CrateRule,
  type Frame,
  framesOf,
  type Press,
  SHOVE,
} from "../../help/crates.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the Rewind guide: a tab for the way back and one for walking
// and pushing, each with a made-up board (not a level), the play of the hand,
// and the rules, each with a row of cells. No DOM.

/**
 * A rule and its picture. `was`: cell and height of the crate's old place;
 * `isStacked`: another crate stands on it.
 */
export type Rule = CrateRule & {
  was?: readonly [cell: number, z: number];
  isStacked?: boolean;
};

/** The rule's row as a board to draw. */
export function pictureOf(rule: Rule): { yard: Yard; state: State } {
  const { ground, items, at, was, isStacked } = rule;
  const yard = yardOf({
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...items],
    start: at,
    flag: items.indexOf("F"),
  });
  const crates = yard.crates.map((c) =>
    was ? { ...c, was: { cell: was[0], z: was[1] } } : c,
  );
  const [low] = crates;
  if (isStacked && low) crates.push({ ...low, z: low.z + 1, was: null });
  return { yard, state: { at, crates } };
}

const BACK: readonly Rule[] = [
  {
    text: {
      en: "The faint copy: where its last push took the crate from.",
      vi: "Hình mờ là chỗ của thùng trước cú đẩy cuối.",
    },
    ground: "000",
    items: "..B",
    was: [1, 0],
    at: 0,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "A crate that fell goes back up as well.",
      vi: "Thùng đã rơi xuống thấp cũng quay lên lại được.",
    },
    ground: "110",
    items: "..B",
    was: [1, 1],
    at: 0,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "Stand on it, and it takes you back with it.",
      vi: "Đứng trên thùng thì nó chở bạn về cùng.",
    },
    ground: "000",
    items: "..B",
    was: [1, 0],
    at: 2,
    dir: "L",
    signs: [{ kind: "go", from: [2.4, 2.1], to: [1.5, 1.2] }],
  },
  {
    text: {
      en: "Pale arrow: the old place is taken, or has changed.",
      vi: "Mũi tên nhạt: chỗ cũ bị chiếm hoặc không còn như trước.",
    },
    ground: "000",
    items: "..B",
    was: [1, 0],
    at: 1,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "It goes back one push only, never two in a row.",
      vi: "Thùng chỉ lùi được một cú đẩy, không lùi hai lần.",
    },
    ground: "0000",
    items: "...B",
    was: [2, 0],
    at: 0,
    dir: "R",
    signs: [{ kind: "no", at: 1, z: 0.4 }],
  },
  {
    text: {
      en: "Beside you: tap the top to walk, a side for back.",
      vi: "Ở ngay cạnh: nhấn mặt trên để đi, mặt bên để tua.",
    },
    ground: "000",
    items: ".B.",
    was: [2, 0],
    at: 0,
    dir: "R",
    signs: [],
  },
];

/** What only two crates can bring. */
const SEVERAL: Rule = {
  text: {
    en: "A crate below another one can't go back.",
    vi: "Thùng bị thùng khác đè lên thì không quay về được.",
  },
  ground: "110",
  items: "..B",
  was: [1, 1],
  at: 0,
  dir: "R",
  isStacked: true,
  signs: [],
};

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  /** A made-up board, which the core accepts (tested). */
  data: { ground: string[]; items: string[] };
  board: Yard;
  frames: readonly Frame<State>[];
  /** The instruction: one short sentence under the demo. */
  text: DemoText;
  rules: readonly Rule[];
};

const RIDE = {
  name: { en: "Way back", vi: "Tua ngược" },
  data: { ground: ["0020", "0000"], items: ["..F.", "SB.."] },
  presses: [
    { letter: "R", tap: 5, z: 0 },
    { letter: "R", tap: 6, z: 0 },
    // Two steps up: only the crate can bring the player high enough.
    { letter: "U", tap: 2, z: 2, isStuck: true },
    { letter: "R", tap: 7, z: 1 },
    { letter: "1", tap: 7, z: 1 },
    { letter: "U", tap: 2, z: 2 },
  ],
  text: {
    en: "Tap a crate: it goes back to where it was pushed from.",
    vi: "Nhấn thùng: nó quay về chỗ trước khi bị đẩy.",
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
  const board = parseYard(rest.data) as Yard;
  return { ...rest, board, frames: framesOf(gameOf(board), presses), rules };
};

/** What the guide of a level with so many crates shows. */
export const lessonsOf = (crates: number): Lesson[] => [
  lesson(RIDE, crates > 1 ? [...BACK, SEVERAL] : BACK),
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
    keys: ["1", "2"],
    text: { en: "Send that crate back", vi: "Đưa thùng số đó quay về" },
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
