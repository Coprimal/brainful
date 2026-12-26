import {
  type Era,
  gameOf,
  type Place,
  parsePlace,
  type State,
} from "../../../core/types/eras-sim.ts";
import { stateOf } from "../../board/room.ts";
import type { Dir } from "../../board/steps.ts";
import { type Frame, framesOf, type Press } from "../../help/crates.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the Then and Now guide: a made-up board (not a level) and the
// play of the hand on it, then the rules, each with a row of cells in both
// times. Every position is a play that the core replays. No DOM.

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Push crates in the past to reach the flag in the present.",
  vi: "Đẩy thùng ở ngày xưa để tới lá cờ ở ngày nay.",
};

// Named first, for Biome takes a written-out `then:` for a promise's.
const then: DemoText = { en: "Then", vi: "Ngày xưa" };
const now: DemoText = { en: "Now", vi: "Ngày nay" };
/** The two times, in the words of the board. */
export const WORDS: Record<Era, DemoText> = { then, now };

export const DEMO = { rows: ["##F#", "SBt."] };
export const BOARD = parsePlace(DEMO) as Place;

const PRESSES: readonly Press[] = [
  // The tree behind the crate stops it.
  { letter: "R", tap: 5, z: 0, isStuck: true },
  { letter: "J", tap: 4, z: 0 },
  { letter: "R", tap: 5, z: 0 },
  { letter: "J", tap: 5, z: 0 },
  { letter: "R", tap: 6, z: 0 },
  { letter: "U", tap: 2, z: 0 },
];

/** `on`: the time whose board the hand is on; `isDown`: it presses. */
export type Shot = Omit<Frame<State>, "z"> & { on: Era; isDown?: boolean };

/** The hand is long on its way to the other board, so things wait for it (ms). */
const AIM_MS = 360;
const DOWN_MS = 120;

const shotsOf = (frames: readonly Frame<State>[]): Shot[] =>
  frames.flatMap(({ z: _, ...f }, n) => {
    // A press ends in the time whose board it was on, a jump as well.
    const on = f.state.era;
    const before = frames[n - 1];
    if (!before) return [{ ...f, on }];
    const aim = { state: before.state, moves: before.moves, tap: f.tap, on };
    return [
      { ...aim, ms: AIM_MS },
      { ...aim, isDown: true, ms: DOWN_MS },
      { ...f, on },
    ];
  });

export const SHOTS: readonly Shot[] = shotsOf(framesOf(gameOf(BOARD), PRESSES));

/** One row of a map, and the play that leads to what is drawn. */
export type Picture = { row: string; moves: string };

export function pictureOf({ row, moves }: Picture): {
  place: Place;
  state: State;
} {
  const cells = [...row];
  const place: Place = {
    w: cells.length,
    h: 1,
    cells,
    start: cells.indexOf("S"),
    // None in most rows: -1, off the board.
    flag: cells.indexOf("F"),
    crates: cells.flatMap((c, i) => (c === "B" ? [i] : [])),
  };
  return { place, state: stateOf(gameOf(place), moves) };
}

/** How many cells a rule shows of its row, from its `from` on. */
export const SHOWN = 2;

/**
 * `of`: only for a level with this character; `refused`: the way the walker, on
 * the first cell shown, can't go in the present.
 */
export type Rule = Picture & {
  text: DemoText;
  from: number;
  of?: "t" | "r";
  refused?: Dir;
};

const RULES: readonly Rule[] = [
  {
    text: {
      en: "Tap the other board: you land on the same cell, if free.",
      vi: "Nhấn bàn kia để nhảy sang đúng ô đó, nếu ô trống.",
    },
    row: "S.",
    moves: "J",
    from: 0,
  },
  {
    text: {
      en: "A push in the present changes nothing in the past.",
      vi: "Đẩy ở ngày nay thì ngày xưa không đổi.",
    },
    // Away again: nothing lies on the crate of the past.
    row: "SB.",
    moves: "RL",
    from: 1,
  },
  {
    text: {
      en: "A push in the past sets every crate of the present anew.",
      vi: "Đẩy ở ngày xưa thì mọi thùng ngày nay xếp lại theo.",
    },
    row: "SB.",
    moves: "JR",
    from: 1,
  },
  {
    text: {
      en: "A sapling then is a tree now: it stops you and crates.",
      vi: "Mầm cây nay đã thành cây: chặn cả bạn lẫn thùng.",
    },
    row: "St",
    moves: "",
    from: 0,
    of: "t",
    refused: "R",
  },
  {
    text: {
      en: "The sapling itself stops nothing: walk or push over it.",
      vi: "Còn mầm cây thì không cản: đi hay đẩy thùng qua được.",
    },
    // Past it, where the tree lets nobody through now.
    row: "St.",
    moves: "JRR",
    from: 1,
    of: "t",
  },
  {
    text: {
      en: "A crate left on the sapling then keeps the tree away.",
      vi: "Để thùng đè lên mầm cây thì ngày nay không có cây.",
    },
    // Pushed on and left again, to show the cell without the tree.
    row: "SBt.",
    moves: "JRJRL",
    from: 2,
    of: "t",
  },
  {
    text: {
      en: "A brick wall then lies in ruins now: you can pass.",
      vi: "Tường gạch ngày xưa, ngày nay đã đổ: đi qua được.",
    },
    row: "Sr.",
    moves: "",
    from: 1,
    of: "r",
  },
];

/** The rules for what a level has; without a level, all of them. */
export function rulesOf(data: unknown): Rule[] {
  const cells = parsePlace(data)?.cells;
  return RULES.filter(({ of }) => !of || !cells || cells.includes(of));
}

/** The link to what most players know of crates. */
export const CRATES: DemoText = { en: "How crates move", vi: "Cách đẩy thùng" };

/** `refused`: the way the crate at cell 1 can't be pushed. */
export type Limit = Picture & { text: DemoText; refused?: Dir };

export const LIMITS: readonly Limit[] = [
  {
    text: {
      en: "You push one crate at a time.",
      vi: "Mỗi lần chỉ đẩy được một thùng.",
    },
    row: "SBB.",
    moves: "",
    refused: "R",
  },
  {
    text: {
      en: "No crate goes onto the flag, then or now.",
      vi: "Thùng không vào được ô cờ, cả xưa lẫn nay.",
    },
    row: "SBF",
    moves: "",
    refused: "R",
  },
  {
    text: {
      en: "Walk away, and it stays: you can't pull.",
      vi: "Đi ra xa thì thùng ở lại: không kéo được.",
    },
    row: ".SB",
    moves: "L",
  },
];

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Walk one step, or push", vi: "Đi một bước, hoặc đẩy" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "Walk or push too", vi: "Cũng để đi hoặc đẩy" },
  },
  {
    keys: ["Space"],
    text: { en: "Jump to the other time", vi: "Nhảy sang thời kia" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last move back", vi: "Lùi lại một bước" },
  },
];
