import { type RoomData, replayRoom } from "../../../core/room.ts";
import {
  type Cliff,
  cliffOf,
  gameOf,
  parseCliff,
  type State,
} from "../../../core/types/wind-sim.ts";
import type { Dir } from "../../board/steps.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";
import { facingOf } from "./logic.ts";

// The pure part of the Glide guide: a made-up board (not a level) with the play
// of the hand, and the rules, each with a small picture. No DOM.

export const DATA: RoomData = {
  ground: ["0200", "0000"],
  items: [".F.W", ".SG."],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseCliff(DATA) as Cliff;

/** To the gem, on to the fan, and a glide down onto the flag. */
export const MOVES = "RRUL";

/**
 * `at`: the cell under the hand; `from`: where the walker was before;
 * `stuck`: a step that can't be made.
 */
export type Frame = {
  state: State;
  moves: string;
  dir: Dir;
  at: number;
  from?: number;
  stuck?: Dir;
  solved?: boolean;
  ms: number;
};

function framesOf(): Frame[] {
  const { states } = replayRoom(gameOf(BOARD), MOVES);
  const start = states[0] as State;
  const out: Frame[] = [
    { state: start, moves: "", dir: "D", at: start.at, ms: 900 },
    // Two steps up are too high: that is what the fan is for.
    { state: start, moves: "", dir: "U", at: BOARD.flag, stuck: "U", ms: 1500 },
  ];
  for (const i of [...MOVES].keys()) {
    const state = states[i + 1] as State;
    const moves = MOVES.slice(0, i + 1);
    const from = states[i]?.at;
    out.push({
      state,
      moves,
      dir: facingOf(moves),
      at: state.at,
      from,
      ms: state.at === BOARD.fans[0] ? 1500 : 900,
    });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
}

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Glide and use the fans. Take every gem, land on the flag.",
  vi: "Lượn và nhờ quạt nâng. Lấy hết ngọc, đáp xuống cờ.",
};

/** A rule and its picture: rows of cells split by "/", the walker on its S. */
export type Rule = {
  text: DemoText;
  ground: string;
  items: string;
  /** Whether the ways of the glides show, as in the game. */
  hasWays?: boolean;
  signs: readonly Sign[];
};

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "On foot: level, one step up, or one step down.",
      vi: "Đi bộ: đi ngang, lên hoặc xuống một bậc.",
    },
    ground: "013",
    items: ".S.",
    signs: [
      { kind: "yes", at: 0, z: 0 },
      { kind: "no", at: 2, z: 3 },
    ],
  },
  {
    text: {
      en: "Off a higher edge you glide, one step lower each cell.",
      vi: "Từ mép cao hơn, bạn lượn, mỗi ô thấp một bậc.",
    },
    ground: "2000",
    items: "S...",
    signs: [{ kind: "go", from: [0.75, 2.9], to: [2.45, 0.5] }],
  },
  {
    text: {
      en: "A fan lifts you three steps: glide any way from there.",
      vi: "Quạt nâng bạn ba bậc, rồi lượn hướng nào cũng được.",
    },
    ground: "000",
    items: ".W.",
    hasWays: true,
    signs: [],
  },
  {
    text: {
      en: "Dashes show each glide, faint behind blocks; tap where it ends.",
      vi: "Nét đứt là đường lượn, sau khối thì mờ. Chạm chỗ đáp.",
    },
    ground: "2000/0200",
    items: "S.../....",
    hasWays: true,
    signs: [],
  },
  {
    text: {
      en: "A higher block in the way: you drop just before it.",
      vi: "Khối cao hơn chắn đường: bạn rơi xuống ngay trước nó.",
    },
    ground: "3003",
    items: "S...",
    hasWays: true,
    signs: [],
  },
  {
    text: {
      en: "Fly over a gem and you don't take it. Land there.",
      vi: "Bay ngang qua không lấy được ngọc. Phải đáp xuống đó.",
    },
    ground: "3000",
    items: "S.G.",
    hasWays: true,
    signs: [{ kind: "no", at: 2, z: 2.9 }],
  },
  {
    text: {
      en: "Glide into a fan and it catches and lifts you again.",
      vi: "Lượn trúng quạt thì nó giữ và nâng bạn lên.",
    },
    ground: "300",
    items: "S.W",
    signs: [{ kind: "go", from: [0.8, 3.9], to: [2.5, 3.3] }],
  },
];

/** The room of a rule and its walker, who is over the fan when no S is there. */
export function pictureOf(rule: Rule): { cliff: Cliff; state: State } {
  const items = rule.items.split("/");
  const ground = rule.ground.split("/");
  const cells = [...items.join("")];
  const start = cells.indexOf(rule.items.includes("S") ? "S" : "W");
  const cliff = cliffOf({
    w: items[0]?.length ?? 0,
    h: items.length,
    ground: [...ground.join("")].map(Number),
    items: cells,
    start,
    flag: -1,
  });
  return { cliff, state: { at: start, left: cliff.gems } };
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
    text: { en: "Walk or glide that way", vi: "Đi hoặc lượn hướng đó" },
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
