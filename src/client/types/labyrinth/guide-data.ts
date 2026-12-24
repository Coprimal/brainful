import type { DemoText, KeyRow } from "../../help/script.ts";
import { type Maze, mazeOf, stepTo } from "./logic.ts";

// The pure part of the labyrinth guide: a made-up maze (not a level) and the
// steps of the hand, which first takes a wrong way to its end. No DOM, no i18n.

export const DATA = {
  rows: ["03022", "22100", "03030", "00010"],
  in: "T0",
  out: "B4",
};

/** The demo's maze (the test checks that the core accepts it). */
export const MAZE = mazeOf(DATA) as Maze;

/** Into a dead end, back out of it, then the way to the exit. */
export const HAND = "DRR" + "URR" + "LLD" + "DRURDD";

export type Frame = { at: number; down: boolean; solved: boolean; ms: number };

/** One step of the hand; the line is drawn at the same speed (guide.css). */
export const STEP_MS = 340;

const framesOf = (): Frame[] => {
  let at = MAZE.b.in.cell;
  const out: Frame[] = [{ at, down: false, solved: false, ms: 900 }];
  let deepest = 0;
  for (const [k, dir] of [...HAND].entries()) {
    at = stepTo(MAZE.b, at, dir as "U");
    out.push({ at, down: true, solved: false, ms: STEP_MS });
    if (k === 5) deepest = out.length - 1;
  }
  // Time to see that it is a dead end, and that the maze is solved.
  const end = out[deepest];
  const last = out[out.length - 1];
  if (end) end.ms = STEP_MS + 900;
  if (last) Object.assign(last, { solved: true, ms: 2400 });
  return out;
};

export const FRAMES: readonly Frame[] = framesOf();

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Draw a line through the maze, from the entrance to the exit.",
  vi: "Vẽ một đường qua mê cung, từ lối vào tới lối ra.",
};

export const RULES = {
  gaps: {
    en: "Go in where an arrow points in, out where one points out.",
    vi: "Mũi tên chỉ vào là lối vào, chỉ ra là lối ra.",
  },
  walls: {
    en: "Walls stop you. There is exactly one way through.",
    vi: "Tường chặn bạn lại. Chỉ có đúng một đường đi qua.",
  },
  back: {
    en: "A dead end? Go back, and the line rubs itself out.",
    vi: "Gặp ngõ cụt? Đi lùi lại, nét vẽ sẽ tự xoá.",
  },
  tap: {
    en: "Tap a cell straight ahead to go there at once.",
    vi: "Chạm một ô trên cùng đoạn thẳng để tới đó ngay.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "One step; hold to go on", vi: "Đi một bước, giữ để đi tiếp" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "The same as the arrows", vi: "Giống các phím mũi tên" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take back the last move", vi: "Hoàn tác lần đi gần nhất" },
  },
];
