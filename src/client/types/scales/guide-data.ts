import type { DemoText, KeyRow } from "../../help/script.ts";
import {
  type Play,
  put,
  type ScalesData,
  type Spot,
  startOf,
  submissionOf,
} from "./logic.ts";

// The pure part of the weights guide: a made-up scale, the taps that level it,
// the rules in words. The game's own logic places the weights, so the guide
// never shows a step the game would refuse.

export const DEMO: ScalesData = {
  scales: [{ left: [3], right: [2] }],
  pool: [2, 1],
};

/** A tap on a loose weight picks it, the next one puts it on a pan. `id` is
 * the target's `data-tap`. */
export const STEPS: readonly { id: string; k: number; to?: Spot }[] = [
  { id: "w0", k: 0 },
  { id: "R", k: 0, to: { scale: 0, pan: "R" } },
  { id: "w1", k: 1 },
  { id: "L", k: 1, to: { scale: 0, pan: "L" } },
];
export const TAPS = STEPS.map((s) => s.id);

/** The board at the start and after each tap. */
export const STATES: Play[] = [startOf(DEMO)];
for (const { k, to } of STEPS) {
  const now = STATES[STATES.length - 1] as Play;
  STATES.push(to ? put(now, k, to) : now);
}
export const DEMO_PLACE = submissionOf(DEMO, STATES[STATES.length - 1] as Play);

/** The instruction: the two ways to place a weight. */
export const TEXT: DemoText = {
  en: "Drag a weight onto a pan, or tap it, then the pan.",
  vi: "Kéo quả cân lên đĩa, hoặc chạm quả rồi chạm đĩa.",
};

export const RULES: Record<"lean" | "level", DemoText> = {
  lean: {
    en: "The heavier side goes down. Each number below is a total.",
    vi: "Bên nặng hơn chìm xuống. Số bên dưới là tổng khối lượng.",
  },
  level: {
    en: "Use every weight, and make every scale level.",
    vi: "Dùng hết quả cân, và cân nào cũng phải thăng bằng.",
  },
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["A–H"],
    text: { en: "Pick the weight with that letter", vi: "Chọn quả có chữ đó" },
  },
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Choose a pan", vi: "Chọn đĩa cân" },
  },
  {
    keys: ["Enter"],
    text: { en: "Put the weight there", vi: "Đặt quả cân lên đó" },
  },
  {
    keys: ["Delete"],
    text: { en: "Take the picked weight off", vi: "Lấy quả đang chọn ra" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Hoàn tác bước cuối" },
  },
];
