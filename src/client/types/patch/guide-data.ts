import { type DemoTap, demoEnd } from "../../help/pieces-demo.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { type PatchData, submissionOf } from "./logic.ts";

// The pure part of the shapes guide: a made-up shape of two pieces, the taps
// that fill it, the rules in words.

export const DEMO: PatchData = {
  rows: ["###", "###", ".##"],
  pieces: [
    ["##", "##"],
    ["###", "..#"],
  ],
};

export const STEPS: readonly DemoTap[] = [
  { id: "p0", k: 0, does: "pick" },
  { id: "c0", k: 0, does: "place", cell: [0, 0] },
  { id: "p1", k: 1, does: "pick" },
  { id: "p1", k: 1, does: "turn" },
  { id: "c1", k: 1, does: "place", cell: [2, 1] },
];
export const TAPS = STEPS.map((s) => s.id);

/** The board once every tap is made. */
export const END = demoEnd(DEMO, STEPS);
export const DEMO_PLACE = submissionOf(END);

/** The instruction: the two ways to place a piece. */
export const TEXT: DemoText = {
  en: "Drag a piece, or tap it and then its place.",
  vi: "Kéo mảnh vào hình, hoặc chạm mảnh rồi chạm chỗ đặt.",
};

export const RULES: Record<"turn" | "fill", DemoText> = {
  turn: {
    en: "Tap a picked piece again to turn it.",
    vi: "Chạm lại mảnh đang chọn để xoay mảnh.",
  },
  fill: {
    en: "Fill the whole shape. Pieces never overlap.",
    vi: "Lấp kín cả hình. Các mảnh không đè lên nhau.",
  },
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["1–9"],
    text: { en: "Pick the piece with that number", vi: "Chọn mảnh có số đó" },
  },
  {
    keys: ["R"],
    text: { en: "Turn the picked piece", vi: "Xoay mảnh đang chọn" },
  },
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move the picked piece", vi: "Di chuyển mảnh đang chọn" },
  },
  {
    keys: ["Enter"],
    text: { en: "Put it down", vi: "Đặt mảnh xuống" },
  },
  {
    keys: ["Delete"],
    text: { en: "Take the picked piece off", vi: "Lấy mảnh đang chọn ra" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Hoàn tác bước cuối" },
  },
];
