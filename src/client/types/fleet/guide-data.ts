import type { FleetData } from "../../../core/types/fleet-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";

// The pure part of the fleet guide: a made-up 4 x 4 board (not a level) that
// the hand solves, with one wrong ship first, and the texts of the strips.
// No DOM, no i18n runtime.

export const DEMO: FleetData = {
  rows: [".10.", ".1.1", "0.2.", "0.2."],
  ships: [2, 1],
};

/** The hand's taps, [x, y]: a ship beside the 0, which turns red; the same
 * cell again, now water; then the ships, each settled by one number. */
export const CELLS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, 1],
  [0, 0],
  [3, 2],
  [3, 3],
];
export const TAPS = CELLS.map(([x, y]) => `c${x}${y}`);
/** The tap that marks the wrong ship. */
export const WRONG_TAP = 0;
/** The number that turns red then. */
export const WRONG_AT = { x: 0, y: 2 };

/** The wrong ship stands still long enough to see what is red. */
export const PAUSE: readonly Band[] = [{ from: 0, to: WRONG_TAP, rest: 1300 }];

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Tap to mark ships; tap again to mark water.",
  vi: "Chạm để đánh dấu tàu, chạm lần nữa thành nước.",
};

export const RULES = {
  number: {
    en: "A number counts the ship cells around it, and is water itself.",
    vi: "Số đếm các ô tàu quanh nó; ô có số là nước.",
  },
  apart: {
    en: "Ships never touch each other, not even at a corner.",
    vi: "Các tàu không bao giờ chạm nhau, kể cả ở góc.",
  },
  list: {
    en: "Ships are straight. Find every one drawn under the board.",
    vi: "Tàu luôn thẳng. Tìm đủ các tàu vẽ dưới bàn.",
  },
  water: {
    en: "A wave is only your note for water, never needed.",
    vi: "Sóng chỉ là ghi chú cho ô nước, không ghi cũng được.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["Space"],
    text: { en: "Ship, water, then empty", vi: "Tàu, nước, rồi trống" },
  },
  {
    keys: ["X"],
    text: { en: "Mark the cell as water", vi: "Đánh dấu ô là nước" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Undo the last step", vi: "Hoàn tác bước vừa rồi" },
  },
];
