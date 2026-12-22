import type { StrokeData } from "../../../core/types/stroke-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Walk } from "./logic.ts";

// The pure part of the stroke guide: a made-up house, the walk that draws it,
// one small figure per rule, and the words.

export const FIGURE: StrokeData = {
  dots: [
    { x: 2, y: 0 },
    { x: 0, y: 1 },
    { x: 4, y: 1 },
    { x: 0, y: 3 },
    { x: 4, y: 3 },
  ],
  lines: [
    [0, 1],
    [0, 2],
    [1, 2],
    [1, 3],
    [2, 4],
    [3, 4],
  ],
};
export const WALK: Walk = [1, 0, 2, 1, 3, 4, 2];

/** The rules, each with a small figure and what is drawn of it. */
export const RULES: readonly {
  figure: StrokeData;
  walk: Walk;
  text: DemoText;
}[] = [
  {
    figure: {
      dots: [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
        { x: 2, y: 1 },
        { x: 4, y: 0 },
        { x: 4, y: 2 },
      ],
      lines: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 2],
        [2, 0],
      ],
    },
    walk: [2, 0, 1, 2, 3, 4, 2],
    text: {
      en: "Pass a dot as often as you like, a line only once.",
      vi: "Chấm đi qua mấy lần cũng được, đường chỉ một lần.",
    },
  },
  {
    figure: {
      dots: [
        { x: 0, y: 0 },
        { x: 0, y: 2 },
        { x: 2, y: 1 },
        { x: 4, y: 1 },
      ],
      lines: [
        [0, 1],
        [1, 2],
        [2, 0],
        [2, 3],
      ],
    },
    walk: [0, 2, 3],
    text: {
      en: "No way on? Go back along the last line.",
      vi: "Hết đường? Đi ngược lại đường vừa vẽ để bỏ nó.",
    },
  },
];

/** The instruction: what to do, and the goal. */
export const TEXT: DemoText = {
  en: "Drag from dot to dot and draw every line in one go.",
  vi: "Kéo từ chấm sang chấm, vẽ hết các đường trong một nét.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: {
      en: "Pick a dot; press again for another",
      vi: "Chọn chấm; nhấn nữa để đổi",
    },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Start there, or draw to it",
      vi: "Bắt đầu ở đó, hoặc vẽ tới đó",
    },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last line back", vi: "Bỏ đường vừa vẽ" },
  },
];
