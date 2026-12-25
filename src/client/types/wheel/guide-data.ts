import type { Dir } from "../../../core/iso.ts";
import { beside, replayRoom, WELL } from "../../../core/room.ts";
import {
  gameOf,
  type Hall,
  hallOf,
  parseHall,
  type State,
  type WheelData,
} from "../../../core/types/wheel-sim.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";
import { facingOf, wheelOf } from "./logic.ts";

// The pure part of the Turntable guide: a made-up board (not a level) with the
// play of the hand, and the rules, each with a small board. No DOM.

export const DATA: WheelData = {
  ground: ["1113", "...1", "...1", "...1"],
  items: ["..S.", "....", "....", "...F"],
  wheels: [{ x: 1, y: 2, middle: 0, arms: "1--1" }],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseHall(DATA) as Hall;

/** Onto the arm, one turn across, off it and down to the flag. */
export const MOVES = "LD1RD";

/** `at`: the cell under the hand; `lean`: a step that can't be made. */
export type Frame = {
  state: State;
  dir: Dir;
  at: number;
  lean?: Dir;
  /** The hand is on the button of the turntable. */
  isPress?: boolean;
  solved?: boolean;
  ms: number;
};

const framesOf = (): Frame[] => {
  const { states } = replayRoom(gameOf(BOARD), MOVES);
  const state = states[0] as State;
  const out: Frame[] = [
    { state, dir: "D", at: state.at, ms: 900 },
    // Two steps up is too high, so the way is over the turntable.
    {
      state,
      dir: "R",
      at: beside(BOARD, state.at, "R"),
      lean: "R",
      ms: 1500,
    },
  ];
  for (const [i, letter] of [...MOVES].entries()) {
    const state = states[i + 1] as State;
    const wheel = BOARD.wheels[wheelOf(letter)];
    out.push({
      state,
      dir: facingOf(BOARD, MOVES.slice(0, i + 1)),
      at: wheel?.cell ?? state.at,
      isPress: wheel !== undefined,
      ms: wheel ? 1300 : 900,
    });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Turn the turntable to make a way, and reach the flag.",
  vi: "Xoay bàn xoay để mở đường, rồi tới lá cờ.",
};

/** A rule and its picture, seen from where the board starts. */
export type Rule = {
  text: DemoText;
  data: WheelData;
  /** Where the walker is, and the way it looks. */
  at: number;
  dir: Dir;
  /** On row `y`. */
  signs: readonly (Sign & { y: number })[];
};

/** The hall of a rule's picture. */
export function pictureOf({ data, at }: Rule): Hall {
  const items = [...data.items.join("")];
  const [first = ""] = data.ground;
  const room = {
    w: first.length,
    h: data.ground.length,
    ground: [...data.ground.join("")].map((c) =>
      c === "." ? WELL : Number(c),
    ),
    items,
    start: at,
    flag: items.indexOf("F"),
  };
  return hallOf(room, data.wheels);
}

/** A turntable alone, with arms to the back and to the left. */
const ALONE: WheelData = {
  ground: ["...", "...", "..."],
  items: ["...", "...", "..."],
  wheels: [{ x: 1, y: 1, middle: 0, arms: "1--1" }],
};
/** A row of three cells. */
const row = (ground: string, items = "..."): WheelData => ({
  ground: [ground],
  items: [items],
  wheels: [],
});

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "Tap the button: the turntable turns a quarter, from anywhere.",
      vi: "Chạm nút giữa, đứng đâu cũng được: bàn quay một phần tư.",
    },
    data: ALONE,
    at: -1,
    dir: "D",
    signs: [],
  },
  {
    text: {
      en: "Stand on it and it carries you along.",
      vi: "Đứng trên bàn xoay thì nó chở bạn đi cùng.",
    },
    data: ALONE,
    at: 1,
    dir: "D",
    signs: [],
  },
  {
    text: {
      en: "Tap an arm or the middle beside you to step there.",
      vi: "Chạm tay đỡ hoặc ô giữa ngay cạnh để bước sang.",
    },
    data: {
      ground: ["...1", "...1", "...1"],
      items: ["....", "....", "...."],
      wheels: [{ x: 1, y: 1, middle: 0, arms: "-1-1" }],
    },
    at: 7,
    dir: "L",
    signs: [{ kind: "yes", at: 2, z: 1, y: 1 }],
  },
  {
    text: {
      en: "Climb one step up at most, or drop from any height.",
      vi: "Chỉ leo được một bậc, nhảy xuống thì cao mấy cũng được.",
    },
    data: row("103"),
    at: 1,
    dir: "R",
    signs: [
      { kind: "yes", at: 0, z: 1, y: 0 },
      { kind: "no", at: 2, z: 3, y: 0 },
    ],
  },
  {
    text: {
      en: "Take every gem first, then go to the flag.",
      vi: "Lấy hết ngọc trước, rồi mới tới lá cờ.",
    },
    data: row("000", ".GF"),
    at: 0,
    dir: "R",
    signs: [],
  },
];

/** The rule of the turn buttons, which are its picture. */
export const TURN_BOARD: DemoText = {
  en: "Turn the board to look behind high blocks.",
  vi: "Xoay cả bàn chơi để nhìn phía sau các khối cao.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk", vi: "Đi" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "The same as the arrows", vi: "Giống các phím mũi tên" },
  },
  {
    keys: ["1", "2"],
    text: {
      en: "Turn the turntable of that number",
      vi: "Xoay bàn xoay mang số đó",
    },
  },
  {
    keys: ["Q", "E"],
    text: {
      en: "Turn the board left or right",
      vi: "Xoay bàn chơi sang trái, phải",
    },
  },
  {
    keys: ["R", "F"],
    text: { en: "Turn the board up or down", vi: "Xoay bàn chơi lên, xuống" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];
