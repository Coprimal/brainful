import type { MinesData } from "../../../core/types/mines-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { flagged, type Marks, openAt, opening, solvedBy } from "./logic.ts";

// The pure part of the mines guide: a small made-up board (not a level) that
// the hand plays with the board's own rules, once onto a mine, and the rules
// in words. No DOM, no i18n runtime.

export const DEMO: MinesData = {
  rows: ["..*.", "....", "....", "...*"],
  start: 12,
};

/** The hand's presses: cell 2 is a mine, opened too soon; then it is flagged,
 * and the 1 below its left side makes the other cells safe. */
export const HAND: readonly { at: number; long?: true }[] = [
  { at: 7 },
  { at: 2 },
  { at: 2, long: true },
  { at: 3 },
  { at: 7 },
  { at: 11 },
];

export type Frame = {
  marks: Marks;
  /** The mine just opened, or -1. */
  hit: number;
  /** The cell under the hand. */
  at: number;
  down: boolean;
  solved: boolean;
  ms: number;
};

const GLIDE_MS = 620;
const TAP_MS = 260;
/** Clearly longer than a tap. */
const LONG_MS = 800;
/** After a cell opened or got its flag. */
const REST_MS = 520;
/** Long enough to see that this was a mine. */
const HIT_MS = 1500;
const SOLVED_MS = 2000;

const framesOf = (d: MinesData): Frame[] => {
  const out: Frame[] = [];
  let marks: Marks = opening(d);
  for (const { at, long } of HAND) {
    const add = (down: boolean, ms: number, hit = -1) =>
      out.push({ marks, hit, at, down, solved: solvedBy(d, marks), ms });
    add(false, GLIDE_MS);
    add(true, long ? LONG_MS : TAP_MS);
    const got = openAt(d, marks, at);
    if (long) marks = flagged(marks, at);
    else if (got.kind === "open") marks = got.marks;
    else if (got.kind === "mine") {
      add(false, HIT_MS, at);
      marks = opening(d, marks);
    }
    add(false, solvedBy(d, marks) ? SOLVED_MS : REST_MS);
  }
  return out;
};

export const FRAMES: readonly Frame[] = framesOf(DEMO);

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Open every colored cell, except the mines.",
  vi: "Mở hết các ô có màu, trừ ô có mìn.",
};

export const RULES = {
  number: {
    en: "A number counts the mines in the cells around it.",
    vi: "Mỗi số đếm số mìn trong các ô quanh nó.",
  },
  safe: {
    en: "Its mines are all known? The other cells around it are safe.",
    vi: "Đã đủ mìn quanh số thì các ô còn lại an toàn.",
  },
  blank: {
    en: "No number: no mine around, so those cells open too.",
    vi: "Không có số: quanh đó không có mìn, nên tự mở hết.",
  },
  flag: {
    en: "Long press or right-click: a flag, only your own note.",
    vi: "Nhấn giữ hoặc chuột phải: cắm cờ để tự ghi nhớ.",
  },
  mine: {
    en: "A mine closes the board again. You never have to guess.",
    vi: "Trúng mìn thì làm lại từ đầu. Không bao giờ phải đoán.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Open the cell, or as the switch says",
      vi: "Mở ô, hoặc cắm cờ nếu đang chọn",
    },
  },
  {
    keys: ["F"],
    text: { en: "Set or take away a flag", vi: "Cắm cờ hoặc bỏ cờ" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Undo the last step", vi: "Hoàn tác bước vừa rồi" },
  },
];
