import { after, type Turn } from "../../../core/layers.ts";
import {
  type Corner,
  type Heights,
  PLACES,
  PYRAMID,
} from "../../../core/types/tetra-sim.ts";
import { type LayerFrame, PULL_MS } from "../../help/layerFrames.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the tetra guide: a pyramid (not of a level) that the hand
// solves after one wrong turn, and the rules. No DOM.

export const START = after(PYRAMID, PYRAMID.solved, "0r+");
/** The wrong turn, its way back, and the one that solves it. */
const WAY = ["1r-", "1r+", "0r-"] as const;

/** The place on a side by its heights over all four. */
export const placeAt = (side: Corner, heights: Heights) =>
  PLACES.findIndex((p) => p.side === side && p.heights.join() === `${heights}`);
/** In the row at the front corner, on the right side. */
const FRONT = placeAt(2, [2, 5, 0, 2]);
/** In the row under the top tip, on the left side. */
const HIGH = placeAt(3, [5, 2, 2, 0]);

/** Where the sticker at a place is after a turn. */
const goes = (place: number, turn: Turn) =>
  (PYRAMID.turns.get(turn) ?? []).indexOf(place);

const pullOf = (turn: Turn) => ({
  grip: turn.slice(0, -1),
  by: turn.endsWith("+") ? 120 : -120,
});

function framesOf(): LayerFrame[] {
  const [wrong, back, right] = WAY;
  const off = after(PYRAMID, START, wrong);
  const there = goes(FRONT, wrong);
  const pull = PULL_MS + 100;
  return [
    { s: START, hand: FRONT, ms: 1000 },
    { s: START, hand: FRONT, pull: pullOf(wrong), ms: pull },
    { s: off, hand: there, isWrong: true, ms: 1500 },
    { s: off, hand: there, pull: pullOf(back), ms: pull },
    { s: START, hand: FRONT, ms: 600 },
    { s: START, hand: HIGH, ms: 900 },
    { s: START, hand: HIGH, pull: pullOf(right), ms: pull },
    { s: PYRAMID.solved, hand: goes(HIGH, right), solved: true, ms: 2600 },
  ];
}
export const FRAMES = framesOf();

export const TEXT: DemoText = {
  en: "Turn the corners until each side has one color.",
  vi: "Xoay các góc cho tới khi mỗi mặt chỉ còn một màu.",
};

/** The rules, in the order of their pictures (Guide.tsx). */
export const RULES = {
  tip: {
    en: "The tip of a corner turns alone.",
    vi: "Chóp của một góc xoay riêng một mình.",
  },
  row: {
    en: "The row under it takes the tip along.",
    vi: "Hàng ngay dưới xoay thì chóp xoay theo.",
  },
  low: {
    en: "The lowest layer turns alone.",
    vi: "Lớp dưới cùng cũng xoay riêng một mình.",
  },
  corners: {
    en: "All four corners turn like this.",
    vi: "Cả bốn góc đều xoay được như vậy.",
  },
  drag: {
    en: "Drag a triangle along an edge: its part turns.",
    vi: "Kéo một ô dọc theo cạnh, phần chứa ô xoay theo.",
  },
  tap: {
    en: "Or tap a triangle, then one of six arrows.",
    vi: "Hoặc chạm một ô, rồi chạm một trong sáu mũi tên.",
  },
  look: {
    en: "Drag beside the pyramid to look from elsewhere.",
    vi: "Kéo bên cạnh kim tự tháp để nhìn từ phía khác.",
  },
  back: {
    en: "The small picture shows the other two sides.",
    vi: "Hình nhỏ cho thấy hai mặt còn lại.",
  },
  signs: {
    en: "Each color has its own sign; one has none.",
    vi: "Mỗi màu có dấu riêng, một màu không có dấu.",
  },
  done: {
    en: "It does not matter which color ends up where.",
    vi: "Màu nào nằm ở mặt nào cũng được.",
  },
} satisfies Record<string, DemoText>;

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "↓", "→"],
    text: { en: "Move the mark", vi: "Chuyển dấu sang ô khác" },
  },
  {
    keys: ["1", "2", "3"],
    text: { en: "Turn a part the mark is in", vi: "Xoay phần chứa ô đó" },
  },
  {
    keys: ["Shift", "1", "2", "3"],
    text: { en: "Turn it the other way", vi: "Xoay theo chiều ngược lại" },
  },
  {
    keys: ["Q", "E"],
    text: { en: "See it from left or right", vi: "Nhìn từ trái, phải" },
  },
  {
    keys: ["R", "F"],
    text: { en: "See it from below or above", vi: "Nhìn từ dưới, trên" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Undo", vi: "Hoàn tác" },
  },
];
