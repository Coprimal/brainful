import type { DemoText, KeyRow } from "../../help/script.ts";
import {
  board,
  go,
  type Kind,
  type Play,
  type RiverData,
  startOf,
  submissionOf,
} from "./logic.ts";

// The pure part of the river guide: a made-up crossing, the taps that solve
// it, the rules in words. The game's own logic makes the steps, so the guide
// never shows one the game would refuse.

export const DEMO: RiverData = {
  who: ["man", "goat", "cabbage"],
  rowers: ["man"],
  boat: 2,
  unsafe: [["goat", "cabbage"]],
};

/** A tap on someone, or on the arrow. */
export const STEPS: readonly (Kind | "go")[] = [
  "goat",
  "go",
  "goat",
  "go",
  "cabbage",
  "go",
];
/** The targets' `data-tap`: the arrow has a place on each side, the goat one on
 * the bank and one in the boat. */
export const TAPS = ["goat", "over", "goat-off", "back", "cabbage", "over"];

/** The board at the start and after each tap. */
export const STATES: Play[] = [startOf(DEMO)];
for (const s of STEPS) {
  const now = STATES[STATES.length - 1] as Play;
  const next = s === "go" ? go(DEMO, now) : board(DEMO, now, s);
  STATES.push(typeof next === "string" ? now : next);
}
export const DEMO_TRIPS = submissionOf(DEMO, STATES[STATES.length - 1] as Play);

/** The instruction. */
export const TEXT: DemoText = {
  en: "Tap who gets in or out, then the arrow to row.",
  vi: "Chạm để lên hoặc xuống thuyền, rồi chạm mũi tên để chèo.",
};

export const RULES: Record<"row" | "apart" | "pair", DemoText> = {
  row: {
    en: "The boat needs someone with an oar.",
    vi: "Thuyền phải có người cầm mái chèo.",
  },
  // The label of the pairs under the board (`river.pairs`), then their rule.
  apart: { en: "Keep apart:", vi: "Không để riêng:" },
  pair: {
    en: "never leave these two without a rower.",
    vi: "cặp này phải có người chèo ở cùng.",
  },
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["1–8"],
    text: { en: "Get in or out of the boat", vi: "Lên hoặc xuống thuyền" },
  },
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Row to the other bank", vi: "Chèo sang bờ kia" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Hoàn tác bước cuối" },
  },
];
