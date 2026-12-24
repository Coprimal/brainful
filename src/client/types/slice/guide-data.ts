import type { Row } from "../../../core/types/slice-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { OPEN, WHOLE } from "./logic.ts";

// The pure part of the slice guide: one made-up question (not of a level) that
// the hand answers, first by how the cut looks from the side, and the rules. No
// DOM.

/** A cone cut level: it looks like an oval, and is a circle. */
export const DEMO: Row = {
  solid: "cone",
  cut: { n: [0, 0, 1], d: 0 },
  wrong: [
    { n: [1, 0, 0], d: 0 },
    { seen: true },
    { solid: "cube", n: [0, 0, 1], d: 0 },
  ],
  at: 3,
};
/** The place of the option that only looks right. */
const TRAP = 1;

export const TEXT: DemoText = {
  en: "Pick the shape of the cut, as seen from straight ahead.",
  vi: "Chọn hình của vết cắt khi bạn nhìn thẳng vào nó.",
};

export type Frame = {
  stage: number;
  pick: number | null;
  /** The option under the hand, and whether it is pressed. */
  hand: number;
  isDown?: boolean;
  /** The pick failed. */
  isWrong?: boolean;
  solved?: boolean;
  ms: number;
};

const START = { stage: WHOLE, pick: null };
export const FRAMES: readonly Frame[] = [
  { ...START, hand: 0, ms: 1200 },
  { ...START, hand: TRAP, ms: 900 },
  { stage: WHOLE, pick: TRAP, hand: TRAP, isDown: true, ms: 150 },
  { stage: WHOLE, pick: TRAP, hand: TRAP, isWrong: true, ms: 1600 },
  { stage: OPEN, pick: TRAP, hand: TRAP, ms: 2000 },
  { stage: OPEN, pick: TRAP, hand: DEMO.at, ms: 700 },
  { stage: OPEN, pick: DEMO.at, hand: DEMO.at, isDown: true, ms: 150 },
  { stage: OPEN, pick: DEMO.at, hand: DEMO.at, solved: true, ms: 2600 },
];

/** The rules, in the order of their pictures (Guide.tsx). */
export const RULES = {
  level: {
    en: "A cone cut level gives a circle.",
    vi: "Cắt ngang khối nón được hình tròn.",
  },
  upright: {
    en: "Cut upright through its tip, it gives a triangle.",
    vi: "Cắt dọc qua đỉnh nón được hình tam giác.",
  },
  edges: {
    en: "Each flat side the plane crosses gives one straight edge.",
    vi: "Mỗi mặt phẳng của khối bị cắt cho một cạnh thẳng.",
  },
  same: {
    en: "Size and turn do not matter, only the shape.",
    vi: "Không kể kích thước và hướng xoay, chỉ xét hình dạng.",
  },
  turn: {
    en: "Turn the solid to see how the plane lies.",
    vi: "Xoay khối để thấy mặt cắt nằm thế nào.",
  },
  check: {
    en: "The last pick checks all: how many are right, not which.",
    vi: "Chọn đủ sẽ báo đúng mấy câu, không báo câu nào.",
  },
  go: {
    en: "Tap a number to go back to that question.",
    vi: "Chạm vào một số để quay lại câu đó.",
  },
  hint: {
    en: "Hints outline the cut, then take one half away.",
    vi: "Gợi ý vẽ viền vết cắt, rồi bỏ đi một nửa.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["1", "…", "4"],
    text: { en: "Pick a shape", vi: "Chọn hình" },
  },
  {
    keys: ["←", "→"],
    text: { en: "Change the question", vi: "Đổi câu hỏi" },
  },
  {
    keys: ["Q", "E"],
    text: {
      en: "Turn the solid left or right",
      vi: "Xoay khối sang trái, phải",
    },
  },
  {
    keys: ["R", "F"],
    text: { en: "Turn the solid up or down", vi: "Xoay khối lên, xuống" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Undo", vi: "Hoàn tác" },
  },
];
