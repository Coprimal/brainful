import {
  type Board,
  type Heights,
  parseBoard,
  type ShadowData,
  startOf,
} from "../../../core/types/shadow-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { addTo, takeFrom } from "./logic.ts";

// The pure part of the Shadows guide: a made-up board (not a level) with the
// taps of the hand, and the rules. No DOM.

export const DATA: ShadowData = {
  plan: ["##.", "###", ".##"],
  front: [2, 1, 3],
  side: [2, 3, 1],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseBoard(DATA) as Board;

/**
 * The tapped cells: the tower both walls want 3 of; then one in the wrong
 * column, held until its cube goes again; then the right one.
 */
const TAPS: readonly { cell: number; ms: number; isBack?: boolean }[] = [
  { cell: 5, ms: 700 },
  { cell: 5, ms: 1100 },
  { cell: 1, ms: 1500 },
  { cell: 1, ms: 900, isBack: true },
  { cell: 0, ms: 2400 },
];

/** `at`: the cell under the hand. */
export type Frame = {
  heights: Heights;
  at: number;
  /** The finger is held down there. */
  isHeld?: boolean;
  solved?: boolean;
  ms: number;
};

const framesOf = (): Frame[] => {
  let heights: Heights = startOf(BOARD);
  const out: Frame[] = [{ heights, at: 5, ms: 1100 }];
  for (const { cell, ms, isBack } of TAPS) {
    if (isBack) out.push({ heights, at: cell, isHeld: true, ms: 900 });
    heights = isBack ? takeFrom(heights, cell) : addTo(BOARD, heights, cell);
    out.push({ heights, at: cell, ms });
  }
  Object.assign(out[out.length - 1] as Frame, { solved: true });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Stack cubes until both shadows fill their outlines.",
  vi: "Xếp khối để hai cái bóng lấp đầy đường viền.",
};

/** The rules, in the order of their pictures (Guide.tsx). */
export const RULES = {
  tower: {
    en: "The tallest tower of a line makes its shadow, on both walls.",
    vi: "Tháp cao nhất mỗi hàng, mỗi cột tạo bóng trên tường.",
  },
  tap: {
    en: "Tap a tower for one more cube; a full one starts over.",
    vi: "Chạm tháp để thêm một khối; đầy rồi thì về một.",
  },
  take: {
    en: "Hold a tower, or Shift-click it, to take a cube away.",
    vi: "Nhấn giữ tháp, hoặc Shift + nhấp chuột, để bớt một khối.",
  },
  floor: {
    en: "Each tower keeps one cube or more; bare floor stays bare.",
    vi: "Tháp nào cũng còn ít nhất một khối; ô trống để trống.",
  },
  count: {
    en: "Use exactly as many cubes as the number above asks for.",
    vi: "Dùng đúng số khối ghi ở phía trên bàn.",
  },
  plan: {
    en: "The small plan shows each tower's height. Tap it too.",
    vi: "Sơ đồ nhỏ cho biết tháp cao mấy, chạm vào cũng được.",
  },
  turn: {
    en: "Turn the board to look behind tall towers.",
    vi: "Xoay bàn để nhìn phía sau các tháp cao.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Choose a tower", vi: "Chọn tháp" },
  },
  {
    keys: ["Enter"],
    text: { en: "Add a cube", vi: "Thêm một khối" },
  },
  {
    keys: ["1", "2", "3", "4"],
    text: { en: "Set the tower's height", vi: "Đặt độ cao của tháp" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take one cube away", vi: "Bớt một khối" },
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
