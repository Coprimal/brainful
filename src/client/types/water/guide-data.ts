import type { Dir } from "../../../core/iso.ts";
import { replayRoom } from "../../../core/room.ts";
import {
  gameOf,
  type Pool,
  parsePool,
  type State,
  TURN,
  type WaterData,
} from "../../../core/types/water-sim.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";
import { facingOf, turnsOf } from "./logic.ts";

// The pure part of the Water Level guide: a made-up board (not a level) with
// the play of the hand, and the rules, each with a row of three cells. No DOM.

export const DATA: WaterData = {
  ground: ["3120", "0000"],
  items: [".SF.", "2G.."],
  water: 0,
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parsePool(DATA) as Pool;

/** Down to the gem, on to the valve, up with the water and back to the flag. */
export const MOVES = "DLTRUR";

/** `at`: the cell under the hand; `lean`: a step that can't be made. */
export type Frame = {
  state: State;
  dir: Dir;
  turns: ReadonlyMap<number, number>;
  at: number;
  lean?: Dir;
  solved?: boolean;
  ms: number;
};

const framesOf = (): Frame[] => {
  const { states } = replayRoom(gameOf(BOARD), MOVES);
  const start = states[0] as State;
  const first = { state: start, turns: turnsOf(BOARD, "") };
  const out: Frame[] = [
    { ...first, dir: "D", at: start.at, ms: 900 },
    // One step up is too high, which is what the water is for.
    { ...first, dir: "R", at: BOARD.flag, lean: "R", ms: 1500 },
  ];
  for (const [i, letter] of [...MOVES].entries()) {
    const state = states[i + 1] as State;
    const done = MOVES.slice(0, i + 1);
    out.push({
      state,
      dir: facingOf(done),
      turns: turnsOf(BOARD, done),
      at: state.at,
      ms: letter === TURN ? 1300 : 900,
    });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Turn valves to set the water. Take every gem, reach the flag.",
  vi: "Xoay van đặt mực nước. Lấy hết ngọc rồi tới lá cờ.",
};

/** A rule and its picture: three cells in a row, the walker looks right. */
export type Rule = {
  text: DemoText;
  ground: string;
  items: string;
  water: number;
  /** Where the walker is. */
  at: number;
  signs: readonly Sign[];
};

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "You walk level or down, never up.",
      vi: "Bạn đi ngang hoặc đi xuống, không leo lên được.",
    },
    ground: "012",
    items: "...",
    water: 0,
    at: 1,
    signs: [
      { kind: "yes", at: 0, z: 0 },
      { kind: "no", at: 2, z: 2 },
    ],
  },
  {
    text: {
      en: "Tap the valve you stand on: water goes to its number.",
      vi: "Chạm van dưới chân: nước lên hoặc xuống đúng số đó.",
    },
    ground: "100",
    items: "1..",
    water: 1,
    at: 0,
    signs: [],
  },
  {
    text: {
      en: "Rising water lifts you, and you swim over low floors.",
      vi: "Nước dâng thì nâng bạn lên, và bạn bơi qua chỗ thấp.",
    },
    ground: "002",
    items: "...",
    water: 2,
    at: 1,
    signs: [{ kind: "go", from: [1.6, 2.95], to: [2.55, 2.1] }],
  },
  {
    text: {
      en: "Under water, no gem, valve or flag can be used.",
      vi: "Ngọc, van và cờ bị ngập thì không dùng được.",
    },
    ground: "200",
    items: ".G.",
    water: 1,
    at: 0,
    signs: [{ kind: "no", at: 1, z: 1.7 }],
  },
  {
    text: {
      en: "Take every gem first, then go to the flag.",
      vi: "Lấy hết ngọc trước, rồi mới tới lá cờ.",
    },
    ground: "000",
    items: ".GF",
    water: 0,
    at: 0,
    signs: [],
  },
];

/** The rule of the gauge, which is its picture. */
export const GAUGE: DemoText = {
  en: "The gauge shows how high the water stands now.",
  vi: "Thước đo cho biết nước đang ở mức nào.",
};

/** The rule of the turn buttons, which are its picture. */
export const TURN_BOARD: DemoText = {
  en: "Turn the board to look behind high blocks.",
  vi: "Xoay bàn để nhìn phía sau các khối cao.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk or swim", vi: "Đi hoặc bơi" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "The same as the arrows", vi: "Giống các phím mũi tên" },
  },
  {
    keys: ["T"],
    text: { en: "Turn the valve you stand on", vi: "Xoay van dưới chân" },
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
