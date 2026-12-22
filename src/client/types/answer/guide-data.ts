import type { AnswerData } from "../../../core/types/answer-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the "answer" guide: a made-up board (not a level), the keys
// the hand taps, the rules in words.

export const DEMO: AnswerData = {
  lines: ["A + A = 8", "A + B = 10", "B + B = ?"],
  answer: "12",
};
/** The keys, as `data-tap`: the digits, then the check. */
export const TAPS = [...DEMO.answer, "check"];

/** The instruction. */
export const TEXT: DemoText = {
  en: "Work out each shape, type the missing number, then check it.",
  vi: "Tìm số của từng hình, điền số còn thiếu rồi kiểm tra.",
};

export const RULES: readonly { line: string; text: DemoText }[] = [
  {
    line: "A + A = 8",
    text: {
      en: "Same shape, same whole number from 0 to 99: here, 4.",
      vi: "Cùng hình, cùng số nguyên (0 đến 99): ở đây là 4.",
    },
  },
  {
    line: "2 + 3 × 4 = 14",
    text: {
      en: "× and ÷ come before + and −.",
      vi: "Nhân chia trước, cộng trừ sau.",
    },
  },
];

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  { keys: ["0–9"], text: { en: "Type the number", vi: "Điền số" } },
  { keys: ["Enter"], text: { en: "Check it", vi: "Kiểm tra" } },
  {
    keys: ["Backspace"],
    text: { en: "Erase the last digit", vi: "Xoá chữ số cuối" },
  },
];
