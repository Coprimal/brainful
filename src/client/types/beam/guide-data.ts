import {
  type BeamData,
  type Board,
  isSolved,
  parseBoard,
  type Setting,
  startOf,
  turned,
} from "../../../core/types/beam-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the Light Beam guide: a made-up board (not a level) with the
// taps of the hand, and the rules. No DOM.

export const DATA: BeamData = {
  n: 3,
  light: { side: "W", at: 2, z: 0 },
  pillars: [
    { x: 1, y: 2, pieces: "ud.", turns: [3, 0, 0], start: 2 },
    { x: 1, y: 0, pieces: ".T.", turns: [0, 0, 0], start: 1 },
  ],
  crystals: [{ x: 2, y: 0, z: 1 }],
};
/** The demo's board (the test checks that the core accepts it). */
export const BOARD = parseBoard(DATA) as Board;

/** The pillars that are tapped, one after the other. */
const TAPS: readonly number[] = [0, 0, 1];

/** `at`: the pillar under the hand. */
export type Frame = {
  setting: Setting;
  at: number;
  solved?: boolean;
  ms: number;
};

const framesOf = (): Frame[] => {
  let setting: Setting = startOf(BOARD);
  const out: Frame[] = [{ setting, at: 0, ms: 1200 }];
  TAPS.forEach((at, i) => {
    setting = turned(setting, at);
    // The hand goes on before the next tap.
    out.push({ setting, at, ms: 1100 });
    const next = TAPS[i + 1];
    if (next !== undefined && next !== at)
      out.push({ setting, at: next, ms: 700 });
  });
  Object.assign(out[out.length - 1] as Frame, {
    solved: isSolved(BOARD, setting),
    ms: 2400,
  });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Turn the pillars until the light reaches every crystal.",
  vi: "Xoay các cột để tia sáng tới được mọi viên pha lê.",
};

/** The rules, in the order of their pictures (Guide.tsx). */
export const RULES = {
  tube: {
    en: "Light goes into a tube and comes out of its other end.",
    vi: "Tia sáng vào một đầu ống và ra ở đầu kia.",
  },
  mirror: {
    en: "A mirror bends light too; an upright one on both sides.",
    vi: "Gương cũng bẻ hướng tia sáng; gương đứng dùng cả hai mặt.",
  },
  stop: {
    en: "A tube's side and a mirror's wooden back stop the light.",
    vi: "Thân ống và lưng gỗ của gương chặn tia sáng.",
  },
  pillar: {
    en: "A tap turns the whole pillar, with everything on it.",
    vi: "Chạm để xoay cả cột, cùng mọi thứ trên đó.",
  },
  crystal: {
    en: "Light up every crystal; the light goes on through it.",
    vi: "Viên pha lê nào cũng phải sáng; tia sáng đi xuyên qua.",
  },
  faint: {
    en: "A faint line is light behind something or inside a tube.",
    vi: "Vệt sáng mờ là đoạn bị che hoặc ở trong ống.",
  },
  turn: {
    en: "Turn the board to look behind a pillar.",
    vi: "Xoay bàn để nhìn phía sau các cột.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Choose a pillar", vi: "Chọn cột" },
  },
  {
    keys: ["Enter"],
    text: { en: "Turn the pillar", vi: "Xoay cột" },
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
