import type { DemoText, KeyRow } from "../../help/script.ts";
import type { PyramidData, Row } from "./logic.ts";

// The pure part of the pyramid guide: a small level the hand plays to the end,
// the rules, each with a strip, and the keys. No DOM, no i18n runtime.

/** The hand taps these blocks, by index; they give the target. */
export const DEMO: { d: PyramidData; taps: readonly number[] } = {
  d: { blocks: ["+2", "+5", "-1", "+6", "+4", "+3"], targets: [10] },
  taps: [1, 3, 2],
};

export type Strip =
  /** A pyramid with the places of the `used` blocks empty. */
  | { kind: "pyramid"; blocks: readonly string[]; used: readonly number[] }
  /** One row and what it gives; `mark`: the place that is framed. */
  | { kind: "row"; blocks: string[]; row: Row; mark?: number }
  /** Two rows, the second one framed. */
  | {
      kind: "frame";
      blocks: string[];
      rows: readonly Row[];
      targets: number[];
    };

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "Take any blocks, from any place. Each is used only once.",
      vi: "Lấy khối ở bất kỳ chỗ nào. Mỗi khối dùng một lần.",
    },
    strip: { kind: "pyramid", blocks: DEMO.d.blocks, used: DEMO.taps },
  },
  {
    text: {
      en: "A row begins with a + block.",
      vi: "Mỗi hàng bắt đầu bằng một khối dấu +.",
    },
    strip: { kind: "row", blocks: ["+4", "-1", "+3"], row: [0, 1, 2], mark: 0 },
  },
  {
    text: {
      en: "× goes first: 2 × 3 makes 6, then 8 is added.",
      vi: "Nhân trước: 2 × 3 được 6, rồi mới cộng 8.",
    },
    strip: { kind: "row", blocks: ["+8", "+2", "x3"], row: [0, 1, 2] },
  },
  {
    text: {
      en: "Blocks go to the framed row. Tap another row to choose it.",
      vi: "Khối vào hàng có khung. Chạm hàng khác để chọn hàng đó.",
    },
    strip: {
      kind: "frame",
      blocks: ["+5", "+2"],
      rows: [
        [null, null, null],
        [0, 1, null],
      ],
      targets: [7, 9],
    },
  },
];

/** The words above the rows, as on the board. */
export const HEADS: Record<"target" | "now", DemoText> = {
  target: { en: "Target", vi: "Đích" },
  now: { en: "Now", vi: "Đang có" },
};

/** The instruction: what to do, and how to take it back. */
export const TEXT: DemoText = {
  en: "Tap three blocks to make the target. Tap again to send back.",
  vi: "Chạm ba khối để ghép ra đích. Chạm lại để trả về.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Go through the blocks", vi: "Chuyển giữa các khối" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Put it in the row, or back",
      vi: "Đặt vào hàng, hoặc trả về",
    },
  },
  {
    keys: ["1", "2", "3"],
    text: { en: "Choose a row", vi: "Chọn hàng" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];
