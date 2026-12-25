import type { Dir } from "../../../core/iso.ts";
import type { Room } from "../../../core/room.ts";
import {
  gameOf,
  type Hall,
  hallOf,
  parseHall,
  type State,
} from "../../../core/types/magnet-sim.ts";
import { stateOf } from "../../board/room.ts";
import type { DemoText, KeyRow, Sign } from "../../help/script.ts";

// The pure part of the Magnet guide: per kind of block a made-up board (not a
// level) with the play of the hand, and the rules, each with a row of cells.
// No DOM.

/**
 * A press of the hand on cell `tap`, `z` steps up; `isStuck`: it does nothing.
 * In the air (`isAloft`) it is on an arrow.
 */
type Press = {
  letter: string;
  tap: number;
  z: number;
  isAloft?: boolean;
  isStuck?: boolean;
};

export type Frame = Omit<Press, "letter"> & {
  state: State;
  /** Before the last move, when this frame shows it. */
  before: State | null;
  moves: string;
  /** What the player can't do. */
  stuck?: string;
  solved?: boolean;
  ms: number;
};

const framesOf = (board: Hall, presses: readonly Press[]): Frame[] => {
  const game = gameOf(board);
  const [first] = presses;
  let moves = "";
  let state = game.start;
  const out: Frame[] = [
    {
      moves,
      state,
      before: null,
      tap: first?.tap ?? 0,
      z: first?.z ?? 0,
      ms: 900,
    },
  ];
  for (const { letter, ...press } of presses) {
    if (press.isStuck) {
      out.push({
        ...press,
        moves,
        state,
        before: null,
        stuck: letter,
        ms: 1500,
      });
      continue;
    }
    const before = state;
    moves += letter;
    state = stateOf(game, moves);
    out.push({ ...press, moves, state, before, ms: 1000 });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true, ms: 2400 });
  return out;
};

/** A rule and its picture: cells in a row. */
export type Rule = {
  text: DemoText;
  ground: string;
  /** `+`, `-` and `F`, as in a level. */
  items: string;
  /** Another block stands on the first one. */
  isStacked?: boolean;
  /** Where the walker is, and the way it looks. */
  at: number;
  dir: Dir;
  signs: readonly Sign[];
};

/** The rule's row as a board to draw. */
export function pictureOf({ ground, items, isStacked, at }: Rule): {
  hall: Hall;
  state: State;
} {
  const room: Room = {
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...items],
    start: at,
    flag: items.indexOf("F"),
  };
  const hall = hallOf(room);
  const [low] = hall.blocks;
  if (isStacked && low) {
    hall.blocks.push({ cell: low.cell, z: low.z + 1 });
    hall.isPulled.push(hall.isPulled[0] === true);
  }
  return { hall, state: { at, blocks: hall.blocks } };
}

const PULLED: Rule = {
  text: {
    en: "Arrows pointing in: it comes and stops beside you.",
    vi: "Mũi tên hướng vào: khối bay tới, dừng cạnh bạn.",
  },
  ground: "0000",
  items: "+...",
  at: 3,
  dir: "L",
  signs: [],
};

const DRIVEN: readonly Rule[] = [
  {
    text: {
      en: "Arrows pointing out: it flies off until something higher or an edge.",
      vi: "Mũi tên hướng ra: khối bay xa tới khi bị chặn.",
    },
    ground: "00001",
    items: ".-...",
    at: 0,
    dir: "R",
    signs: [],
  },
  {
    text: {
      en: "Beside you: tap the block to climb, its arrows to push.",
      vi: "Khối ngay cạnh: nhấn khối để leo, nhấn mũi tên để đẩy.",
    },
    ground: "000",
    items: ".-.",
    at: 0,
    dir: "R",
    signs: [{ kind: "go", from: [0.55, 1.15], to: [1.5, 1.1] }],
  },
];

const FLAG: DemoText = {
  en: "No block ever stops where the flag is.",
  vi: "Khối không bao giờ dừng ở chỗ lá cờ.",
};
const PIT: DemoText = {
  en: "It flies over pits and drops only where it stops.",
  vi: "Khối bay qua hố, chỉ rơi xuống ở chỗ dừng.",
};

/** What holds for both kinds; the pictures have the given one. */
const common = (isPulled: boolean): Rule[] => {
  const kind = isPulled ? "+" : "-";
  return [
    {
      text: {
        en: "The magnet only reaches blocks that stand as high as you.",
        vi: "Nam châm chỉ với tới khối đứng ngang bậc với bạn.",
      },
      ...(isPulled
        ? { ground: "1110", items: "+..+", at: 2 }
        : { ground: "11110", items: ".-..-", at: 3 }),
      dir: "L",
      signs: isPulled
        ? [
            { kind: "yes", at: 0, z: 2 },
            { kind: "no", at: 3, z: 1 },
          ]
        : [
            { kind: "yes", at: 1, z: 2 },
            { kind: "no", at: 4, z: 1 },
          ],
    },
    {
      text: {
        en: "Anything higher in between stops it. Lower cells do not.",
        vi: "Vật cao hơn thì chặn đường. Chỗ thấp hơn thì không.",
      },
      ground: "0100",
      items: `${kind}...`,
      at: 3,
      dir: "L",
      signs: [{ kind: "no", at: 1, z: 1 }],
    },
    isPulled
      ? {
          text: PIT,
          ground: "1001",
          items: "+...",
          at: 3,
          dir: "L",
          signs: [{ kind: "move", from: [2.5, 1.4], to: [2.5, 0.4] }],
        }
      : {
          text: PIT,
          ground: "11002",
          items: ".-...",
          at: 0,
          dir: "R",
          signs: [{ kind: "move", from: [3.5, 1.4], to: [3.5, 0.4] }],
        },
    {
      text: {
        en: "Walk into a block to climb it. It never slides.",
        vi: "Đi vào khối là leo lên nó, khối không trượt đi.",
      },
      ground: "000",
      items: `.${kind}.`,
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
    isPulled
      ? {
          text: FLAG,
          ground: "0000",
          items: "+.F.",
          at: 3,
          dir: "L",
          signs: [{ kind: "no", at: 1, z: 0.5 }],
        }
      : {
          text: FLAG,
          ground: "0000",
          items: ".-.F",
          at: 0,
          dir: "R",
          signs: [],
        },
  ];
};

const stacked = (isPulled: boolean): Rule => ({
  text: {
    en: "A block with another one on it can't be moved.",
    vi: "Khối có khối khác đè lên thì không dời được.",
  },
  ground: "000",
  items: isPulled ? "+.." : ".-.",
  isStacked: true,
  at: isPulled ? 2 : 0,
  dir: isPulled ? "L" : "R",
  signs: [{ kind: "no", at: isPulled ? 0 : 1, z: 0.5 }],
});

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  /** A made-up board, which the core accepts (tested). */
  data: { ground: string[]; items: string[] };
  board: Hall;
  frames: readonly Frame[];
  /** The instruction: one short sentence under the demo. */
  text: DemoText;
  rules: readonly Rule[];
};

const PULL = {
  name: { en: "Pull", vi: "Hút" },
  data: { ground: ["0020", "0000"], items: ["..F.", "+.S."] },
  presses: [
    // Two steps up: a block has to stand right here.
    { letter: "U", tap: 2, z: 2, isStuck: true },
    { letter: "R", tap: 7, z: 0 },
    { letter: "l", tap: 4, z: 1 },
    { letter: "L", tap: 6, z: 1 },
    { letter: "U", tap: 2, z: 2 },
  ],
  text: {
    en: "Arrows in the air? Tap the block and it comes to you.",
    vi: "Thấy mũi tên trên không thì nhấn khối để hút nó lại.",
  },
};

const PUSH = {
  name: { en: "Push away", vi: "Đẩy" },
  data: { ground: ["00002", "10000"], items: ["....F", "S.-.."] },
  presses: [
    // The block stands lower: out of reach, and no arrows show.
    { letter: "r", tap: 7, z: 1, isStuck: true },
    { letter: "R", tap: 6, z: 0 },
    { letter: "r", tap: 8, z: 0, isAloft: true },
    { letter: "R", tap: 7, z: 0 },
    { letter: "R", tap: 8, z: 0 },
    { letter: "R", tap: 9, z: 1 },
    { letter: "U", tap: 4, z: 2 },
  ],
  text: {
    en: "Tap the arrows in the air and the block flies away.",
    vi: "Nhấn mũi tên trên không thì khối bay ra xa.",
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
  const board = parseHall(rest.data) as Hall;
  return { ...rest, board, frames: framesOf(board, presses), rules };
};

/** What a level's guide shows: a tab per kind of block it has. */
export function lessonsOf(isPulled: readonly boolean[]): Lesson[] {
  const [hasPull, hasPush] = [
    isPulled.includes(true),
    isPulled.includes(false),
  ];
  if (hasPull && hasPush)
    return [
      lesson(PULL, [PULLED, ...common(true)]),
      lesson(PUSH, [...DRIVEN, stacked(false)]),
    ];
  const pile = isPulled.length > 1 ? [stacked(hasPull)] : [];
  return hasPush
    ? [lesson(PUSH, [...DRIVEN, ...common(false), ...pile])]
    : [lesson(PULL, [PULLED, ...common(true), ...pile])];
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
    keys: ["Shift", "←", "↑", "→", "↓"],
    text: {
      en: "Use the magnet that way",
      vi: "Dùng nam châm về hướng đó",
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
