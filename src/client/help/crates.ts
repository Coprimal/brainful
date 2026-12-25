import type { Dir } from "../../core/iso.ts";
import type { RoomGame } from "../../core/room.ts";
import { stateOf } from "../board/room.ts";
import type { DemoText, Sign } from "./script.ts";

// What the guides of all types with crates share: how the frames of a demo come
// about, and the lesson on walking and pushing (a made-up board, not a level).
// No DOM.

/** A press of the hand on cell `tap`, `z` steps up; `isStuck`: it does nothing. */
export type Press = {
  letter: string;
  tap: number;
  z: number;
  isStuck?: boolean;
};

export type Frame<S> = Omit<Press, "letter"> & {
  state: S;
  moves: string;
  /** What the player can't do. */
  stuck?: string;
  solved?: boolean;
  ms: number;
};

/** The frames of a demo, which the last press wins. */
export const framesOf = <S>(
  game: RoomGame<S>,
  presses: readonly Press[],
): Frame<S>[] => {
  const [first] = presses;
  let moves = "";
  let state = game.start;
  const { tap, z } = first ?? { tap: 0, z: 0 };
  const out: Frame<S>[] = [{ moves, state, tap, z, ms: 900 }];
  for (const { letter, ...press } of presses) {
    if (press.isStuck) {
      out.push({ ...press, moves, state, stuck: letter, ms: 1500 });
      continue;
    }
    moves += letter;
    state = stateOf(game, moves);
    out.push({ ...press, moves, state, ms: 1000 });
  }
  Object.assign(out[out.length - 1] as Frame<S>, { solved: true, ms: 2400 });
  return out;
};

/** A rule and its picture: cells in a row; `B` and `F` as in a level. */
export type CrateRule = {
  text: DemoText;
  ground: string;
  items: string;
  /** Where the walker is, and the way it looks. */
  at: number;
  dir: Dir;
  signs: readonly Sign[];
};

export const CRATE_RULES: readonly CrateRule[] = [
  {
    text: {
      en: "Arrow on top: a tap pushes it, you can't climb it.",
      vi: "Có mũi tên: nhấn là đẩy thùng, lúc này không leo được.",
    },
    ground: "000",
    items: ".B.",
    at: 0,
    dir: "R",
    signs: [{ kind: "move", from: [2.05, 0.5], to: [2.75, 0.5] }],
  },
  {
    text: {
      en: "No arrow, at an edge or a block: you climb it.",
      vi: "Không có mũi tên (mép bàn, khối cao): bạn leo lên.",
    },
    ground: "001",
    items: ".B.",
    at: 0,
    dir: "R",
    signs: [{ kind: "go", from: [0.55, 1.15], to: [1.5, 1.1] }],
  },
  {
    text: {
      en: "Pushed over a drop, it falls and fills the hole.",
      vi: "Đẩy qua chỗ thấp, thùng rơi xuống và lấp hố.",
    },
    ground: "110",
    items: ".B.",
    at: 0,
    dir: "R",
    signs: [{ kind: "move", from: [2.1, 1.7], to: [2.55, 0.5] }],
  },
  {
    text: {
      en: "It never goes onto the flag: there you climb it too.",
      vi: "Thùng không vào được ô cờ: bạn cũng leo lên.",
    },
    ground: "000",
    items: ".BF",
    at: 0,
    dir: "R",
    signs: [{ kind: "go", from: [0.55, 1.15], to: [1.5, 1.1] }],
  },
  {
    text: {
      en: "You climb one step at most, but go down any height.",
      vi: "Chỉ leo được một bậc, nhưng xuống cao mấy cũng được.",
    },
    ground: "201",
    items: "...",
    at: 1,
    dir: "R",
    signs: [
      { kind: "no", at: 0, z: 2 },
      { kind: "yes", at: 2, z: 1 },
    ],
  },
];

export const SHOVE = {
  name: { en: "Crates", vi: "Thùng" },
  data: { ground: ["0002", "0000"], items: ["..SF", "..B."] },
  presses: [
    // Two steps up is too high, which makes the crate a step.
    { letter: "R", tap: 3, z: 2, isStuck: true },
    { letter: "L", tap: 1, z: 0 },
    { letter: "D", tap: 5, z: 0 },
    { letter: "R", tap: 6, z: 0 },
    { letter: "R", tap: 7, z: 1 },
    { letter: "U", tap: 3, z: 2 },
  ],
  text: {
    en: "Walk into a crate to push it, or to climb it.",
    vi: "Đi vào thùng để đẩy nó, hoặc để leo lên nó.",
  },
};
