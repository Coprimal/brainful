import type { Dir } from "../../../core/iso.ts";
import {
  type BounceData,
  parseYard,
  type Yard,
} from "../../../core/types/bounce-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { leapOf, lengthOf } from "./flight.ts";
import { runOf, type Setup, springsOf, tapped } from "./logic.ts";

// The pure part of the Bounce guide: a tab for the springs and one for how high
// the ball gets, each with a made-up board (not a level), the play of the hand,
// and the rules, each with a row of cells. No DOM.

/** The hand taps a cell, which sets a spring, or lets the ball go. */
type Press = { cell: number } | "go";

export type Frame = {
  setup: Setup;
  /** The setup whose way is still drawn, from the last try. */
  tried: Setup | null;
  /** The cell under the finger. */
  tap: number;
  /** The ball flies, then lies where it got to. */
  isFlight: boolean;
  solved?: boolean;
  ms: number;
};

/** After a miss the ball lies there this long, with a sign. */
const MISS_MS = 1300;

function framesOf(yard: Yard, presses: readonly Press[]): Frame[] {
  let setup: Setup = [];
  let tried: Setup | null = null;
  const cellOf = (press: Press | undefined) =>
    typeof press === "object" ? press.cell : yard.start;
  const still = (tap: number, ms: number): Frame => ({
    setup,
    tried,
    tap,
    isFlight: false,
    ms,
  });
  const out: Frame[] = [still(cellOf(presses[0]), 900)];
  for (const [i, press] of presses.entries()) {
    if (press !== "go") {
      setup = tapped(yard, setup, press.cell);
      tried = null;
      out.push(still(press.cell, 1000));
      continue;
    }
    const { hops, end } = runOf(yard, setup);
    const springs = springsOf(setup);
    const ms = lengthOf(hops.map((hop) => leapOf(yard, springs, hop)));
    const isIn = end === "in";
    out.push({
      ...still(yard.start, ms + (isIn ? 0 : MISS_MS)),
      isFlight: true,
    });
    tried = setup;
    if (isIn) out.push({ ...still(yard.start, 2400), solved: true });
    else out.push(still(cellOf(presses[i + 1]), 900));
  }
  return out;
}

/** A rule and its picture: cells in a row, or in two with a `/` between. */
export type Rule = {
  text: DemoText;
  ground: string;
  /** `S`, `F` and `G`, as in a level. */
  items: string;
  setup: Setup;
  /** So many leaps of the ball are drawn. */
  way?: number;
  /** How high each leap gets, over it. */
  heights?: readonly number[];
  /** A spring goes from one cell to another. */
  move?: [number, number];
  /** A crossed sign on this cell. */
  no?: number;
};

/** The rule's row as a board to draw; it may do without a ball or a basket. */
export function yardOf(rule: Rule): Yard {
  const rows = rule.ground.split("/");
  const ground = [...rows.join("")].map(Number);
  const items = [...rule.items.replace("/", "")];
  return {
    w: rows[0]?.length ?? 0,
    h: rows.length,
    ground,
    items,
    start: items.indexOf("S"),
    flag: items.indexOf("F"),
    throw: "R",
    springs: 1,
    gems: items.flatMap((c, i) => (c === "G" ? [i] : [])),
  };
}

const at = (cell: number, dir: Dir = "R"): Setup => [{ cell, dir }];

const SPRINGS: readonly Rule[] = [
  {
    text: {
      en: "Tap a cell to set a spring, tap again to turn it.",
      vi: "Nhấn một ô để đặt lò xo, nhấn nữa để xoay.",
    },
    ground: "00",
    items: "..",
    setup: at(1),
  },
  {
    text: {
      en: "None left? The last one you touched moves there.",
      vi: "Hết lò xo? Cái vừa chạm sẽ chuyển sang ô đó.",
    },
    ground: "000",
    items: "...",
    setup: at(0),
    move: [0, 2],
  },
  {
    text: {
      en: "Shift and click a spring, or hold it: it goes away.",
      vi: "Shift và nhấn, hoặc giữ lâu, để bỏ lò xo đi.",
    },
    ground: "00",
    items: "..",
    setup: at(1),
    no: 1,
  },
  {
    text: {
      en: "The spring under the ball is fixed. Dots show its throw.",
      vi: "Lò xo dưới bóng cố định, dấu chấm là cú ném.",
    },
    ground: "00",
    items: "S.",
    setup: [],
    way: 1,
  },
  {
    text: {
      en: "Dots: the way of the last try, up to what you change.",
      vi: "Dấu chấm: đường bóng vừa đi, tới chỗ bạn sửa.",
    },
    ground: "000",
    items: "...",
    setup: at(0),
    way: 2,
  },
];

const GEMS: readonly Rule[] = [
  {
    text: {
      en: "Touch every gem first, only then land in the basket.",
      vi: "Chạm hết các viên ngọc rồi mới vào giỏ.",
    },
    ground: "000",
    items: "SGF",
    setup: [],
  },
  {
    text: {
      en: "A spring can stand on a gem's cell too.",
      vi: "Ô có ngọc cũng đặt được lò xo.",
    },
    ground: "00",
    items: ".G",
    setup: at(1),
  },
];

const HEIGHTS: readonly Rule[] = [
  {
    text: {
      en: "A spring throws three steps high, each landing takes one off.",
      vi: "Lò xo ném cao ba bậc, mỗi lần chạm đất bớt một.",
    },
    ground: "0000",
    items: "S...",
    setup: [],
    way: 9,
    heights: [3, 2, 1],
  },
  {
    text: {
      en: "From high up the ball bounces higher and further.",
      vi: "Rơi từ trên cao thì bóng nảy cao và xa hơn.",
    },
    ground: "20000",
    items: "S....",
    setup: [],
    way: 9,
  },
  {
    text: {
      en: "A block higher than its bounce stops the ball.",
      vi: "Khối cao hơn tầm nảy thì chặn bóng lại.",
    },
    ground: "0002",
    items: "S...",
    setup: [],
    way: 9,
    no: 3,
  },
  {
    text: {
      en: "Over the edge of the board the ball is gone.",
      vi: "Ra khỏi mép bàn thì bóng rơi mất.",
    },
    ground: "00",
    items: "S.",
    setup: [],
    way: 9,
  },
  {
    text: {
      en: "Faint dots: there the ball is behind a block.",
      vi: "Chấm mờ: chỗ đó bóng ở phía sau khối.",
    },
    ground: "000/030",
    items: "S../...",
    setup: [],
    way: 2,
  },
];

/** One tab: a demo of its own and what goes with it. */
export type Lesson = {
  name: DemoText;
  /** A made-up board, which the core accepts (tested). */
  data: BounceData;
  board: Yard;
  frames: readonly Frame[];
  /** The instruction: one short sentence under the demo. */
  text: DemoText;
  rules: readonly Rule[];
};

const PLACE = {
  name: { en: "Springs", vi: "Lò xo" },
  data: {
    ground: ["0002", "0000"],
    items: ["...F", "S..."],
    throw: "R" as const,
    springs: 1,
  },
  // Without a spring it stops short; the first tap has the arrow wrong.
  presses: ["go", { cell: 7 }, { cell: 7 }, "go"] as const,
  text: {
    en: "Set up the springs, then let the ball go into the basket.",
    vi: "Đặt lò xo, rồi thả cho bóng nảy vào giỏ.",
  },
};

const BOUNCE = {
  name: { en: "Bounces", vi: "Độ nảy" },
  data: {
    // The block in front hides where the ball lands before the basket.
    ground: ["00002", "00002"],
    items: ["S...F", "....."],
    throw: "R" as const,
    springs: 1,
  },
  presses: ["go", { cell: 2 }, "go"] as const,
  text: {
    en: "The ball bounces lower each time, until a spring throws it again.",
    vi: "Bóng nảy thấp dần, tới khi gặp lò xo mới.",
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
  return { ...rest, board, frames: framesOf(board, presses), rules };
};

/** What the guide shows; the gems only where the level has some. */
export const lessonsOf = (hasGems: boolean): Lesson[] => [
  lesson(PLACE, hasGems ? [...SPRINGS, ...GEMS] : SPRINGS),
  lesson(BOUNCE, HEIGHTS),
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
    text: { en: "Choose a cell", vi: "Chọn ô" },
  },
  {
    keys: ["Space"],
    text: { en: "Place a spring or turn it", vi: "Đặt hoặc xoay lò xo" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the spring away", vi: "Bỏ lò xo đi" },
  },
  {
    keys: ["Enter"],
    text: { en: "Let the ball go", vi: "Thả bóng" },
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
];
