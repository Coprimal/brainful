import type { GearsData } from "../../../core/types/gears-sim.ts";
import { canJam } from "../../../core/types/gears-solve.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { type Board, newBoard, place } from "./logic.ts";
import { type Place, type Places, placesOf, UNIT } from "./places.ts";

// The pure part of the gears guide: the demo's board (not a level) and its
// play, frame by frame, the rules in words, and the small machines that are
// their pictures. No DOM.

// ---- The demo. ----

export const DEMO: GearsData = {
  height: 12,
  motor: [3, 3, 2, 1],
  bells: [[9, 3, 2, -1]],
  still: [],
  pegs: [
    [6, 7],
    [3, 7],
    [8, 8],
  ],
  tray: [2, 3],
};
/** Its tray is beside the field, so that it is low. */
export const FIELD = 11.4 * UNIT;
export const [DEMO_WIDTH, DEMO_HEIGHT] = [17 * UNIT, 12 * UNIT];
const TRAY = (FIELD + DEMO_WIDTH) / 2;
export const PLACES: Places = {
  ...placesOf(DEMO),
  tray: [
    [TRAY, 106],
    [TRAY, 42],
  ],
  small: 0.8,
};

export type Frame = {
  ms: number;
  board: Board;
  hand: Place;
  /** The gear in the hand, and the peg it is taken to. */
  held: { gear: number; at: Place; over: number | null } | null;
};

/** The large gear drives the bell the wrong way, then it is moved. */
const MOVES = [
  { gear: 1, peg: 0, wait: 1700 },
  { gear: 1, peg: 2, wait: 500 },
  { gear: 0, peg: 1, wait: 2400 },
] as const;
/** The hand's way, as long as the transitions (help/iso-demo.css), and a rest. */
const GLIDE = 480;
const PRESS = 260;
const LOOK = 700;
/** Where the hand comes in from. */
const IN: Place = [TRAY - 14, DEMO_HEIGHT];

export const FRAMES: readonly Frame[] = (() => {
  let board = newBoard(DEMO);
  const frames: Frame[] = [{ ms: LOOK, board, hand: IN, held: null }];
  for (const { gear, peg, wait } of MOVES) {
    const from = PLACES.pegs[board.on.indexOf(gear)] ?? PLACES.tray[gear];
    const to = PLACES.pegs[peg];
    frames.push(
      { ms: GLIDE, board, hand: from, held: null },
      { ms: PRESS, board, hand: from, held: { gear, at: from, over: null } },
      { ms: GLIDE, board, hand: to, held: { gear, at: to, over: peg } },
    );
    board = place(board, gear, peg) as Board;
    frames.push({ ms: wait, board, hand: to, held: null });
  }
  return frames;
})();

// ---- The rules. ----

export type Rule = { of: "goal" | "touch" | "still" | "jam"; text: DemoText };

const GOAL: Rule = {
  of: "goal",
  text: {
    en: "Drag gears onto pegs until each bell turns as its arrow shows.",
    vi: "Kéo bánh răng lên trục để chuông quay đúng chiều mũi tên.",
  },
};
const TOUCH: Rule = {
  of: "touch",
  text: {
    en: "Two gears that touch turn opposite ways.",
    vi: "Hai bánh chạm nhau thì quay ngược chiều nhau.",
  },
};
const STILL: Rule = {
  of: "still",
  text: {
    en: "A sleeping gear must stand still: no turning gear may touch it.",
    vi: "Bánh đang ngủ phải đứng yên: đừng để bánh quay chạm vào.",
  },
};
const JAM: Rule = {
  of: "jam",
  text: {
    en: "3 or 5 gears in a closed ring clash: all are stuck.",
    vi: "Vòng khép kín 3 hoặc 5 bánh thì tất cả bị kẹt.",
  },
};

/** The rules for what a level has; all of them without a level. */
export const rulesOf = (d?: GearsData): Rule[] => [
  GOAL,
  TOUCH,
  ...(!d || d.still.length > 0 ? [STILL] : []),
  ...(!d || canJam(d) ? [JAM] : []),
];

/** Small machines, the pictures of the rules; a gear on each of the pegs. */
const machine = (d: Partial<GearsData>): Board => {
  const pegs = d.pegs ?? [[3, 3]];
  const data: GearsData = {
    // Out of the picture; it drives the first gear.
    motor: [3, -1, 2, 1],
    ...{ bells: [], still: [], ...d },
    ...{ pegs, tray: pegs.map(() => 2) },
  };
  return pegs.reduce((b, _, i) => place(b, i, i) as Board, newBoard(data));
};
/** How far below the motor the other two of a ring stand. */
const LOW = 3 + 2 * Math.sqrt(3);
export const MACHINES = {
  goal: machine({ bells: [[7, 3, 2, 1]] }),
  touch: machine({
    pegs: [
      [3, 3],
      [7, 3],
    ],
  }),
  jam: machine({
    motor: [5, 3, 2, 1],
    pegs: [
      [3, LOW],
      [7, LOW],
    ],
  }),
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "→", "↑", "↓"],
    text: { en: "Choose a peg", vi: "Chọn trục" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Next gear that fits, or none", vi: "Đổi bánh, hoặc bỏ trống" },
  },
  { keys: ["Delete"], text: { en: "Empty the peg", vi: "Bỏ trống trục" } },
  {
    keys: ["Backspace"],
    text: { en: "Take back the last move", vi: "Lùi lại một bước" },
  },
];
