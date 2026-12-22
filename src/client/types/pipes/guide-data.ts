import {
  type Board,
  flow,
  parseRows,
  turned,
} from "../../../core/types/pipes-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { inletOf, leaksOf } from "./logic.ts";

// The pure part of the pipes guide: a made-up 3 x 3 board, the taps that
// solve it, what each reading rule looks like, and the words. Where the
// water and the leaks are after each tap comes from the core's own flow.

export const ROWS = ["658", "334", "2bc"];
export const SOURCE = { x: 0, y: 0 };

/** The tiles tapped, in order: x, y. */
export const TAP_CELLS: readonly (readonly [number, number])[] = [
  [1, 0],
  [2, 2],
  [1, 1],
  [1, 1],
];
export const TAPS = TAP_CELLS.map(([x, y]) => `t${x}${y}`);

/** The board at the start and after each tap. */
export const STATES: Board[] = [parseRows(ROWS) as Board];
for (const [x, y] of TAP_CELLS) {
  const b = STATES[STATES.length - 1] as Board;
  const at = y * b.w + x;
  const tiles = b.tiles.map((t, i) => (i === at ? turned(t, 1) : t));
  STATES.push({ ...b, tiles });
}

const FLOWS = STATES.map((b) => flow(b, SOURCE.y * b.w + SOURCE.x));

/** How many taps bring water to tile `i` (0: it has water from the start). */
export const wetAfter = (i: number): number =>
  FLOWS.findIndex((d) => d[i] !== -1);

/** The side water enters tile `i` at, on the solved board. */
export const inlet = (i: number): number =>
  inletOf(STATES[STATES.length - 1] as Board, FLOWS[FLOWS.length - 1] ?? [], i);

/** Each leak, from the state it shows in to the one it is gone in. */
export const LEAKS: { i: number; k: number; from: number; to: number }[] = [];
for (const [n, b] of STATES.entries())
  for (const i of b.tiles.keys())
    for (const k of leaksOf(b, FLOWS[n] ?? [], i)) {
      const open = LEAKS.find((l) => l.i === i && l.k === k && l.to === n);
      if (open) open.to = n + 1;
      else LEAKS.push({ i, k, from: n, to: n + 1 });
    }

/** The two reading rules, each with two tiles; the left one has water. */
export const RULES: readonly { tiles: [number, number]; text: DemoText }[] = [
  {
    tiles: [2, 8],
    text: {
      en: "Water runs where two open ends meet.",
      vi: "Hai đầu ống gặp nhau thì nước chảy qua.",
    },
  },
  {
    tiles: [2, 5],
    text: {
      en: "A red dot is a leak: that end meets nothing.",
      vi: "Chấm đỏ là chỗ rò: đầu ống chưa nối với gì.",
    },
  },
];

/** The instruction: what a tap does, and the goal. */
export const TEXT: DemoText = {
  en: "Tap a tile to turn it. Bring water to every tile.",
  vi: "Chạm để xoay ống. Đưa nước tới mọi ô.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between tiles", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Turn the tile", vi: "Xoay ống" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last turn back", vi: "Hoàn tác lần xoay cuối" },
  },
];
