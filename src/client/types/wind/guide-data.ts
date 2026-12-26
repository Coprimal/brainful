import { beside, type RoomData } from "../../../core/room.ts";
import {
  type Cliff,
  cliffOf,
  gameOf,
  isFan,
  nowOf,
  parseCliff,
  type State,
} from "../../../core/types/wind-sim.ts";
import type { Dir } from "../../board/steps.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";

// The pure part of the Glide guide: a tab for gliding and, where a level has
// fans that stand still, one for them. Each has a made-up board (not a level),
// the play of the hand, and the rules with a small picture each. No DOM.

/** A step, or one with `!` that the player tries and can't make. */
type Press = Dir | `!${Dir}`;

/**
 * `at`: the cell under the hand; `from`: the state before the move;
 * `stuck`: a step that can't be made.
 */
export type Frame = {
  state: State;
  moves: string;
  dir: Dir;
  at: number;
  from?: State;
  stuck?: Dir;
  solved?: boolean;
  ms: number;
};

function framesOf(board: Cliff, presses: readonly Press[]): Frame[] {
  const game = gameOf(board);
  let state = game.start;
  let moves = "";
  const out: Frame[] = [{ state, moves, dir: "D", at: state.at, ms: 900 }];
  for (const press of presses) {
    const dir = press.slice(-1) as Dir;
    if (press !== dir) {
      const at = beside(board, state.at, dir);
      out.push({ state, moves, dir, at, stuck: dir, ms: 1500 });
      continue;
    }
    const from = state;
    state = game.moves(from).find((m) => m.letter === dir)?.state ?? from;
    moves += dir;
    const ms = isFan(nowOf(board, state), state.at) ? 1500 : 900;
    out.push({ state, moves, dir, at: state.at, from, ms });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
}

/** A rule and its picture: rows of cells split by "/", the walker on its S. */
export type Rule = {
  text: DemoText;
  ground: string;
  items: string;
  /** Whether the ways of the glides show, as in the game. */
  hasWays?: boolean;
  signs: readonly Sign[];
};

const GLIDE: readonly Rule[] = [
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

const STILL: readonly Rule[] = [
  {
    text: {
      en: "A fan that stands still is a floor like any other.",
      vi: "Quạt đứng yên thì chỉ như sàn thường.",
    },
    ground: "00",
    items: "SO",
    signs: [],
  },
  {
    text: {
      en: "Fly off a fan: it stops, and the still ones start.",
      vi: "Bay khỏi quạt: quạt ấy tắt, quạt đứng yên bắt đầu thổi.",
    },
    ground: "000",
    items: "W.O",
    hasWays: true,
    signs: [],
  },
  {
    text: {
      en: "Glide off a block and the fans stay as they are.",
      vi: "Lượn từ mép khối thì các quạt giữ nguyên.",
    },
    ground: "3000",
    items: "S..O",
    hasWays: true,
    signs: [],
  },
];

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  /** A made-up board, which the core accepts (tested). */
  data: RoomData;
  board: Cliff;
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
  const board = parseCliff(rest.data) as Cliff;
  return { ...rest, board, frames: framesOf(board, presses) };
};

const LESSONS: readonly Lesson[] = [
  lesson({
    name: { en: "Gliding", vi: "Bay lượn" },
    data: { ground: ["0200", "0000"], items: [".F.W", ".SG."] },
    // Two steps up are too high: that is what the fan is for.
    presses: ["!U", "R", "R", "U", "L"],
    text: {
      en: "Glide and use the fans. Take every gem, land on the flag.",
      vi: "Lượn và nhờ quạt nâng. Lấy hết ngọc, đáp xuống cờ.",
    },
    rules: GLIDE,
  }),
  lesson({
    name: { en: "Fans in turn", vi: "Quạt luân phiên" },
    data: { ground: ["0002"], items: ["WSOF"] },
    // The fan by the flag stands still at first: it lifts nobody.
    presses: ["R", "!R", "L", "L", "R", "R"],
    text: {
      en: "Each time you fly off a fan, the others take over.",
      vi: "Mỗi lần bạn bay khỏi một quạt, nhóm quạt kia thổi thay.",
    },
    rules: STILL,
  }),
];

/** What the guide shows; the fans in turn only where the level has some. */
export const lessonsOf = (hasStill: boolean): readonly Lesson[] =>
  hasStill ? LESSONS : LESSONS.slice(0, 1);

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
