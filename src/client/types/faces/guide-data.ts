import { after, type Turn } from "../../../core/layers.ts";
import { cubeOf } from "../../../core/types/faces-sim.ts";
import { type LayerFrame, PULL_MS } from "../../help/layerFrames.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the faces guide: a small cube (not of a level) that the hand
// solves after one wrong turn, and the rules. No DOM.

export const CUBE = cubeOf(2);
export const START = after(CUBE, CUBE.solved, "z1+");
/** The wrong turn, its way back, and the one that solves it. */
export const WAY: readonly Turn[] = ["x1+", "x1-", "z1-"];

/** The place at one corner on one side, as in `Place`. */
const placeAt = (at: string, axis: number) =>
  CUBE.places.findIndex((p) => p.at.join("") === at && p.axis === axis);
const LOW = placeAt("110", 1);
const LEFT = placeAt("011", 1);

/** Where the sticker at a place is after a turn. */
const goes = (place: number, turn: Turn) =>
  (CUBE.turns.get(turn) ?? []).indexOf(place);

const pullOf = (turn: Turn) => ({
  grip: turn.slice(0, -1),
  by: turn.endsWith("+") ? 90 : -90,
});

function framesOf(): LayerFrame[] {
  const [wrong, back, right] = WAY as [Turn, Turn, Turn];
  const off = after(CUBE, START, wrong);
  const high = goes(LOW, wrong);
  const pull = PULL_MS + 100;
  return [
    { s: START, hand: LOW, ms: 1000 },
    { s: START, hand: LOW, pull: pullOf(wrong), ms: pull },
    { s: off, hand: high, isWrong: true, ms: 1500 },
    { s: off, hand: high, pull: pullOf(back), ms: pull },
    { s: START, hand: LOW, ms: 600 },
    { s: START, hand: LEFT, ms: 900 },
    { s: START, hand: LEFT, pull: pullOf(right), ms: pull },
    { s: CUBE.solved, hand: goes(LEFT, right), solved: true, ms: 2600 },
  ];
}
export const FRAMES = framesOf();

export const TEXT: DemoText = {
  en: "Turn the layers until each side has one color.",
  vi: "Xoay các lớp cho tới khi mỗi mặt chỉ còn một màu.",
};

/** The rules, in the order of their pictures (Guide.tsx). */
export const RULES = {
  drag: {
    en: "Drag a square: its layer goes along.",
    vi: "Kéo một ô, cả lớp của nó xoay theo.",
  },
  tap: {
    en: "Or tap a square, then an arrow.",
    vi: "Hoặc chạm một ô, rồi chạm mũi tên.",
  },
  /** Only for the large cube. */
  middle: {
    en: "The middle layers turn as well.",
    vi: "Các lớp ở giữa cũng xoay được.",
  },
  look: {
    en: "Drag beside the cube to look from elsewhere.",
    vi: "Kéo bên cạnh khối để nhìn từ phía khác.",
  },
  back: {
    en: "The small picture shows the three sides at the back.",
    vi: "Hình nhỏ cho thấy ba mặt bị khuất phía sau.",
  },
  signs: {
    en: "Each color has its own sign; one has none.",
    vi: "Mỗi màu có dấu riêng, một màu không có dấu.",
  },
  done: {
    en: "It does not matter which color ends up on top.",
    vi: "Màu nào nằm ở mặt trên cũng được.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "↓", "→"],
    text: { en: "Move the mark", vi: "Chuyển dấu sang ô khác" },
  },
  {
    keys: ["Shift", "←", "↑", "↓", "→"],
    text: { en: "Turn its layer that way", vi: "Xoay lớp của ô theo hướng đó" },
  },
  {
    keys: ["Q", "E"],
    text: {
      en: "See the cube from left or right",
      vi: "Nhìn khối từ trái, phải",
    },
  },
  {
    keys: ["R", "F"],
    text: { en: "See it from below or above", vi: "Nhìn khối từ dưới, trên" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Undo", vi: "Hoàn tác" },
  },
];
