import type { RecallData } from "../../../core/types/recall-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { isSolved, type Play, START, tapped, ticked, waitOf } from "./logic.ts";

// The pure part of the recall guide: a short game, played with the board's
// own rules, and the rules in words. No DOM, no i18n runtime.

export const DEMO: RecallData = {
  size: 3,
  rounds: [[4], [1, 5], [6, 3, 7]],
};

/** What the hand taps; the first tap of round 2 is out of order. */
export const HAND: readonly number[] = [4, 5, 1, 5, 6, 3, 7];

export type Frame = {
  play: Play;
  /** The square under the hand, or null: the hand rests beside the board. */
  at: number | null;
  /** The hand is down: the square under it is tapped. */
  down: boolean;
  ms: number;
};

const GLIDE_MS = 480;
const DOWN_MS = 300;
/** Long enough to see that the tap was wrong. */
const WRONG_MS = 1500;
const SOLVED_MS = 2000;

const framesOf = (d: RecallData, hand: readonly number[]): Frame[] => {
  const out: Frame[] = [];
  let play = START;
  for (const at of hand) {
    for (let ms = waitOf(play); ms !== null; ms = waitOf(play)) {
      // The rest after a tap was the hand's.
      if (play.phase === "show") out.push({ play, at: null, down: false, ms });
      play = ticked(d, play);
    }
    out.push({ play, at, down: false, ms: GLIDE_MS });
    play = tapped(d, play, at);
    const ms = isSolved(d, play)
      ? SOLVED_MS
      : play.phase === "wrong"
        ? WRONG_MS
        : play.phase === "right"
          ? 2 * DOWN_MS
          : DOWN_MS;
    out.push({ play, at, down: true, ms });
  }
  return out;
};

export const FRAMES: readonly Frame[] = framesOf(DEMO, HAND);

export type Rule = "watch" | "tap" | "more" | "wrong";

export const RULES: readonly { rule: Rule; text: DemoText }[] = [
  {
    rule: "watch",
    text: {
      en: "Flat squares: watch them light up one by one.",
      vi: "Ô phẳng: hãy xem từng ô sáng lên.",
    },
  },
  {
    rule: "tap",
    text: {
      en: "Raised squares: your turn. Tap in the same order.",
      vi: "Ô nổi: đến lượt bạn. Chạm lại đúng thứ tự.",
    },
  },
  {
    rule: "more",
    text: {
      en: "Each round is a new order, one square longer.",
      vi: "Mỗi vòng là một thứ tự mới, dài thêm một ô.",
    },
  },
  {
    rule: "wrong",
    text: {
      en: "A wrong tap shows the round again. The clock runs on.",
      vi: "Chạm sai thì xem lại vòng đó. Đồng hồ vẫn chạy.",
    },
  },
];

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between the squares", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Tap the square", vi: "Chạm vào ô" },
  },
  {
    keys: ["Backspace"],
    text: { en: "See the round again", vi: "Xem lại vòng này" },
  },
];
