import type { SequenceData } from "../../../core/types/sequence-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import {
  nextOpen,
  put,
  rightOf,
  startOf,
  submissionOf,
  type Typed,
  type,
} from "./logic.ts";

// The pure part of the sequence guide: a round of two rows (not a level) that
// the hand plays, one wrong number included, and the rules in words. No DOM,
// no i18n runtime.

/** Always 3 more; then steps that grow by 1. */
export const DEMO: SequenceData = {
  rows: [
    { shown: [3, 6, 9, 12, 15], next: 18 },
    { shown: [1, 2, 4, 7, 11], next: 16 },
  ],
};

/** What the hand taps: a digit, the pad's other keys, or row 2. */
export type Tap = number | "erase" | "check" | "row";
export const HAND: readonly Tap[] = [
  1,
  8,
  "row",
  1,
  5, // the step before once more: wrong
  "check",
  "erase",
  6,
  "check",
];

export type Frame = {
  typed: Typed;
  /** The row chosen. */
  at: number;
  hand: Tap;
  down: boolean;
  /** How many were right at the check that failed. */
  right: number | null;
  solved: boolean;
  ms: number;
};

/** Time to look at a new row and its steps first. */
const LOOK_MS = 2000;
const GLIDE_MS = 620;
const TAP_MS = 260;
const REST_MS = 240;
/** Long enough to read how many are right. */
const WRONG_MS = 1800;
const SOLVED_MS = 2200;

const framesOf = (): Frame[] => {
  const out: Frame[] = [];
  let now: Omit<Frame, "ms"> = {
    typed: startOf(DEMO),
    at: 0,
    hand: 5,
    down: false,
    right: null,
    solved: false,
  };
  const add = (ms: number, next: Partial<Frame>) => {
    now = { ...now, ...next };
    out.push({ ...now, ms });
  };
  add(LOOK_MS, {});
  for (const hand of HAND) {
    add(GLIDE_MS, { hand });
    const digits = now.typed[now.at] ?? "";
    if (hand === "row") {
      add(TAP_MS, { down: true, at: 1 });
      add(LOOK_MS, { down: false });
    } else if (hand === "check") {
      add(TAP_MS, { down: true });
      const all = submissionOf(now.typed) && nextOpen(now.typed, 0) === null;
      const right = rightOf(DEMO, now.typed);
      const solved = !!all && right === DEMO.rows.length;
      add(solved ? SOLVED_MS : WRONG_MS, {
        down: false,
        solved,
        right: solved ? null : right,
      });
    } else {
      const next = hand === "erase" ? digits.slice(0, -1) : type(digits, hand);
      add(TAP_MS, {
        down: true,
        typed: put(now.typed, now.at, next),
        right: null,
      });
      add(REST_MS, { down: false });
    }
  }
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Find the rule of each row and type the next number.",
  vi: "Tìm quy luật của mỗi dãy rồi gõ số tiếp theo.",
};

export const RULES = {
  steps: {
    en: "First look at the steps from number to number.",
    vi: "Trước hết, xem các bước từ số này sang số kia.",
  },
  change: {
    en: "Steps can grow, shrink or take turns.",
    vi: "Các bước có thể lớn dần, nhỏ dần hoặc luân phiên.",
  },
  other: {
    en: "Numbers can also multiply, or add the two before.",
    vi: "Cũng có thể là nhân, hoặc cộng hai số đứng trước.",
  },
  mixed: {
    en: "Up and down? Look at every second number.",
    vi: "Lúc tăng lúc giảm? Hãy nhìn cách một số một.",
  },
  check: {
    en: "A check tells how many rows are right, not which.",
    vi: "Kiểm tra sẽ biết đúng mấy dãy, không biết dãy nào.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  { keys: ["0–9"], text: { en: "Type the number", vi: "Gõ số" } },
  { keys: ["↑", "↓"], text: { en: "Go to another row", vi: "Chọn dãy khác" } },
  {
    keys: ["Backspace"],
    text: { en: "Erase the last digit", vi: "Xoá chữ số cuối" },
  },
  {
    keys: ["Enter"],
    text: { en: "Next empty box, then check", vi: "Tới ô trống, rồi kiểm tra" },
  },
];
