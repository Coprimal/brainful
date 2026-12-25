import type { Dir } from "../../../core/iso.ts";
import { replayRoom } from "../../../core/room.ts";
import {
  type Ground,
  gameOf,
  parseGround,
  type SinkData,
  type State,
} from "../../../core/types/sink-sim.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";
import { facingOf } from "./logic.ts";

// The pure part of the Soft Ground guide: a made-up board (not a level) with
// the play of the hand, and the rules, each with a row of three cells. No DOM.

export const DATA: SinkData = {
  ground: ["222", "200"],
  items: ["S.F", ".G."],
  soft: [".#.", "..."],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseGround(DATA) as Ground;

/** Over the soft cell down to the gem, and back up on it to the flag. */
export const MOVES = "RDUR";
/** After so many moves the hand taps a firm cell, two steps up. */
const WRONG = { after: 2, dir: "L", at: 3 } as const;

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
  const { states } = replayRoom(gameOf(BOARD), MOVES);
  const out: Frame[] = [];
  for (const [i, state] of states.entries()) {
    const dir = facingOf(MOVES.slice(0, i));
    out.push({ state, dir, at: state.at, ms: i ? 1100 : 900 });
    if (i === WRONG.after)
      out.push({
        state,
        dir: WRONG.dir,
        at: WRONG.at,
        lean: WRONG.dir,
        ms: 1500,
      });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Leave a cell with dots and it sinks. It becomes a step.",
  vi: "Rời ô có chấm thì nó lún xuống, thành bậc để leo.",
};

/** A rule and its picture: three cells in a row, the walker looks right. */
export type Rule = {
  text: DemoText;
  ground: string;
  /** `#` where the ground gives way. */
  soft: string;
  /** `G` and `F`, as in a level. */
  items?: string;
  /** Where the walker is, or -1. */
  at: number;
  signs: readonly Sign[];
};

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "Only cells with dots sink: one step each time you leave.",
      vi: "Chỉ ô có chấm mới lún: một bậc mỗi lần bạn rời.",
    },
    ground: "212",
    soft: ".#.",
    at: 2,
    signs: [{ kind: "move", from: [1.5, 2.6], to: [1.5, 1.5] }],
  },
  {
    text: {
      en: "The dots tell how many steps it can still sink.",
      vi: "Số chấm cho biết ô còn lún được mấy bậc.",
    },
    ground: "321",
    soft: "###",
    at: -1,
    signs: [],
  },
  {
    text: {
      en: "With no dots left it is flat and sinks no more.",
      vi: "Hết chấm thì ô nằm sát đất, không lún nữa.",
    },
    ground: "000",
    soft: ".#.",
    at: 0,
    signs: [],
  },
  {
    text: {
      en: "You climb one step at most, never two.",
      vi: "Bạn chỉ leo được một bậc, không leo được hai.",
    },
    ground: "201",
    soft: "..#",
    at: 1,
    signs: [
      { kind: "no", at: 0, z: 2 },
      { kind: "yes", at: 2, z: 1 },
    ],
  },
  {
    text: {
      en: "You can go down from any height.",
      vi: "Đi xuống thì cao mấy cũng được.",
    },
    ground: "200",
    soft: "...",
    at: 0,
    signs: [{ kind: "go", from: [0.95, 2.4], to: [1.5, 0.15] }],
  },
  {
    text: {
      en: "Take every gem first, then go to the flag.",
      vi: "Lấy hết ngọc trước, rồi mới tới lá cờ.",
    },
    ground: "000",
    soft: "...",
    items: ".GF",
    at: 0,
    signs: [],
  },
];

/** The rule's row as a board to draw. */
export function pictureOf({ ground, soft, items = "...", at }: Rule): {
  room: Pick<Ground, "w" | "flag" | "soft" | "ground">;
  state: State;
} {
  const high = [...ground].map(Number);
  const where = (cells: string, sign: string) =>
    [...cells].flatMap((c, i) => (c === sign ? [i] : []));
  return {
    room: {
      w: ground.length,
      flag: items.indexOf("F"),
      soft: where(soft, "#"),
      ground: high,
    },
    state: { at, high, left: where(items, "G") },
  };
}

/** The rule of the turn buttons, which are its picture. */
export const TURN_BOARD: DemoText = {
  en: "Turn the board to look behind high blocks.",
  vi: "Xoay bàn để nhìn phía sau các khối cao.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk one step", vi: "Đi một bước" },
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
