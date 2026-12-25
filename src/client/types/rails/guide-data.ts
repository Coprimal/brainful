import type { Dir } from "../../../core/iso.ts";
import { replayRoom } from "../../../core/room.ts";
import {
  endOf,
  gameOf,
  parseYard,
  type Rail,
  type RailsData,
  type State,
  type Yard,
  yardOf,
} from "../../../core/types/rails-sim.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";
import { blockOfLetter, facingOf } from "./logic.ts";

// The pure part of the On Rails guide: a made-up board (not a level) with the
// play of the hand, and the rules, each with a small board. No DOM.

export const DATA: RailsData = {
  ground: ["200", "000", "000"],
  items: ["FS.", "...", "..."],
  rails: [{ x: 1, y: 2, z: 0, dir: "U", len: 2 }],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseYard(DATA) as Yard;

/** Onto the block, along with it, and up to the flag. */
export const MOVES = "DD1L";
/** What the hand tries first: the walker stands on the rail. */
export const WRONG = "1";

/** `at`, `z`: where the hand is; `bump`: a tap that moves nothing. */
export type Frame = {
  state: State;
  dir: Dir;
  at: number;
  z: number;
  bump?: string;
  solved?: boolean;
  ms: number;
};

const framesOf = (): Frame[] => {
  const { states } = replayRoom(gameOf(BOARD), MOVES);
  const state = states[0] as State;
  const [rail] = BOARD.rails;
  const block = (s: State) => {
    const { cell, z } = endOf(rail as Rail, s.gone[0] === true);
    return { at: cell, z: z + 1 };
  };
  /** Where the walker stands. */
  const spot = (s: State) => {
    const on = block(s);
    if (s.at === on.at) return on;
    return { at: s.at, z: BOARD.ground[s.at] ?? 0 };
  };
  const out: Frame[] = [
    { state, dir: "D", at: state.at, z: 0, ms: 900 },
    { state, dir: "D", ...block(state), bump: WRONG, ms: 1500 },
  ];
  for (const [i, letter] of [...MOVES].entries()) {
    const state = states[i + 1] as State;
    const isTap = blockOfLetter(letter) >= 0;
    out.push({
      state,
      dir: facingOf(MOVES.slice(0, i + 1)),
      ...spot(state),
      ms: isTap ? 1300 : 1000,
    });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Move the blocks along their rails, and reach the flag.",
  vi: "Cho các khối chạy trên ray để tới được lá cờ.",
};

/** A rule and its picture, seen from where the board starts. */
export type Rule = {
  text: DemoText;
  data: RailsData;
  /** Where the walker is, if at all, and the way it looks. */
  at: number;
  dir: Dir;
  signs: readonly Sign[];
};

/** The yard of a rule's picture. */
export function pictureOf({ data, at }: Rule): Yard {
  const items = [...data.items.join("")];
  const room = {
    w: (data.ground[0] ?? "").length,
    h: data.ground.length,
    ground: [...data.ground.join("")].map(Number),
    items,
    start: at,
    flag: items.indexOf("F"),
  };
  return yardOf(room, data.rails);
}

/** A row of cells, with a block at its left end or none. */
const row = (
  ground: string,
  rail?: Partial<RailsData["rails"][number]>,
  items = ground.replace(/./g, "."),
): RailsData => ({
  ground: [ground],
  items: [items],
  rails: rail ? [{ x: 0, y: 0, z: 0, dir: "R", len: 2, ...rail }] : [],
});

export const RULES: readonly Rule[] = [
  {
    text: {
      en: "Tap a block: it goes to the other end of its rail.",
      vi: "Chạm một khối để nó chạy sang đầu ray bên kia.",
    },
    data: row("000", {}),
    at: -1,
    dir: "D",
    signs: [],
  },
  {
    text: {
      en: "Tap a block beside you to step onto it.",
      vi: "Chạm khối ngay bên cạnh để bước lên nó.",
    },
    data: row("000", { x: 1, len: 1 }),
    at: 0,
    dir: "R",
    signs: [{ kind: "yes", at: 1, z: 1 }],
  },
  {
    text: {
      en: "To send a block beside you, tap its rail.",
      vi: "Muốn khối bên cạnh chạy đi, chạm vào ray của nó.",
    },
    data: row("000", { x: 1, len: 1 }),
    at: 0,
    dir: "R",
    signs: [{ kind: "yes", at: 2, z: 0 }],
  },
  {
    text: {
      en: "Tap the block under you: it carries you along, or up.",
      vi: "Chạm khối dưới chân: nó chở bạn sang ngang hoặc lên cao.",
    },
    data: row("00", { dir: "^", len: 1 }),
    at: 0,
    dir: "D",
    signs: [],
  },
  {
    text: {
      en: "It stays if another block or you are in its way.",
      vi: "Khối đứng yên nếu có khối khác hoặc bạn chắn đường.",
    },
    data: row("000", {}),
    at: 2,
    dir: "L",
    signs: [{ kind: "no", at: 0, z: 1 }],
  },
  {
    text: {
      en: "Posts and rails never stop you; a block does, even high up.",
      vi: "Cột, ray không cản đường; khối thì có, dù ở trên cao.",
    },
    data: row("000", { z: 1 }),
    at: 1,
    dir: "R",
    signs: [
      { kind: "no", at: 0, z: 2 },
      { kind: "yes", at: 2, z: 0 },
    ],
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
      { kind: "yes", at: 0, z: 1 },
      { kind: "no", at: 2, z: 3 },
    ],
  },
  {
    text: {
      en: "Take every gem first, then go to the flag.",
      vi: "Lấy hết ngọc trước, rồi mới tới lá cờ.",
    },
    data: row("000", undefined, ".GF"),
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
    keys: ["1", "2", "3", "4", "5"],
    text: {
      en: "Move that block, even one beside you",
      vi: "Cho khối đó chạy, dù ở ngay cạnh",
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
