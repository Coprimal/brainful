import type { Question } from "../../../core/types/matrix-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import {
  nextOpen,
  type Picks,
  picked,
  rightOf,
  submissionOf,
} from "./logic.ts";

// The pure part of the matrix guide: a round of two questions (not a level)
// that the hand plays, one wrong pick included, and the rules in words. No
// DOM, no i18n runtime.

const LINE = ["star", "circle", "square"] as const;

/** Shapes by row and sizes by column; then arrows by row, that turn. */
export const DEMO: { questions: Question[] } = {
  questions: [
    {
      kind: "figure",
      cells: Array.from({ length: 8 }, (_, i) => ({
        shape: LINE[Math.floor(i / 3)] ?? "star",
        size: i % 3,
      })),
      options: [
        { shape: "square", size: 0 },
        { shape: "circle", size: 2 },
        { shape: "star", size: 2 },
        { shape: "star", size: 1 },
        { shape: "square", size: 2 },
        { shape: "circle", size: 0 },
      ],
      answer: 4,
    },
    {
      kind: "figure",
      cells: [0, 1, 2, 2, 3, 4, 4, 5].map((turn) => ({ shape: "arrow", turn })),
      options: [2, 6, 0, 4, 7, 3].map((turn) => ({ shape: "arrow", turn })),
      answer: 1,
    },
  ],
};

/** The options the hand taps, one after the other: 3 is wrong. */
export const HAND: readonly number[] = [4, 3, 1];

export type Frame = {
  picks: Picks;
  /** The question shown. */
  at: number;
  /** The option under the hand. */
  hand: number;
  down: boolean;
  /** How many were right at the check that failed. */
  right: number | null;
  solved: boolean;
  ms: number;
};

/** Time to look at the question first. */
const LOOK_MS = 1400;
const GLIDE_MS = 700;
const TAP_MS = 260;
const REST_MS = 900;
/** Long enough to read how many are right. */
const WRONG_MS = 1800;
const SOLVED_MS = 2200;

const framesOf = (): Frame[] => {
  const out: Frame[] = [];
  let picks: Picks = DEMO.questions.map(() => null);
  let at = 0;
  let hand = 5;
  let right: number | null = null;
  const add = (ms: number, more: Partial<Frame> = {}) =>
    out.push({
      picks,
      at,
      hand,
      down: false,
      right,
      solved: false,
      ms,
      ...more,
    });
  for (const n of HAND) {
    if (right === null) add(LOOK_MS);
    hand = n;
    add(GLIDE_MS);
    picks = picked(picks, at, n);
    right = null;
    add(TAP_MS, { down: true });
    if (submissionOf(picks)) {
      const got = rightOf(DEMO, picks);
      const solved = got === picks.length;
      right = solved ? null : got;
      add(solved ? SOLVED_MS : WRONG_MS, { solved });
    } else add(REST_MS);
    at = nextOpen(picks, at) ?? at;
  }
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Pick the picture that belongs in the empty place.",
  vi: "Chọn hình hợp với ô còn trống.",
};

export const RULES = {
  lines: {
    en: "Find the rule: look along the rows, then down the columns.",
    vi: "Tìm quy luật: nhìn theo từng hàng, rồi từng cột.",
  },
  one: {
    en: "One thing at a time: shape, filling, size, number, direction.",
    vi: "Xét từng điểm: hình dạng, phần tô, kích cỡ, số lượng, hướng.",
  },
  dots: {
    en: "Some rows add or subtract: the first two make the third.",
    vi: "Có khi hai ô đầu cộng hoặc trừ ra ô thứ ba.",
  },
  check: {
    en: "All answered: you learn how many are right, not which.",
    vi: "Trả lời hết sẽ biết đúng mấy câu, không biết câu nào.",
  },
  back: {
    en: "Tap a number to go back and change an answer.",
    vi: "Chạm vào số để quay lại câu đó và đổi đáp án.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["1–6"],
    text: { en: "Pick a picture, row by row", vi: "Chọn hình, theo từng hàng" },
  },
  {
    keys: ["←", "→"],
    text: { en: "Go to another question", vi: "Chuyển sang câu khác" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last pick back", vi: "Bỏ lần chọn vừa rồi" },
  },
];
