import { type Paper, problemOf, spread } from "../../../core/types/ink-sim.ts";
import { search } from "../../../core/types/ink-solve.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import {
  change,
  chosenAfter,
  dropsOf,
  type Game,
  paperOf,
  placed,
  type Setup,
  startOf,
  without,
} from "./logic.ts";

// The pure part of the Days Ago guide: what happened to the paper, a made-up
// board (not a level) with the taps of the hand on it, then the rules, each
// with a small paper. No DOM.

/** The ink of today, the drops on it and how it looked `ago` days before. */
export type Picture = {
  rows: string[];
  ages: number[];
  setup: Setup;
  ago?: number;
};

export const pictureOf = ({ rows, ages }: Picture) =>
  paperOf({ rows, ages }) as Paper;

export const TABS: readonly DemoText[] = [
  { en: "Your task", vi: "Nhiệm vụ" },
  { en: "How ink spreads", vi: "Mực loang" },
  { en: "How to place", vi: "Cách đặt" },
];

/** One drop from the day it fell to today, when only its ink is left to see. */
export const STORY: readonly { day: DemoText; picture: Picture }[] = [
  {
    day: { en: "2 days ago", vi: "2 ngày trước" },
    picture: {
      rows: [".....", ".....", "..o..", ".....", "....."],
      ages: [2],
      setup: [12],
      ago: 2,
    },
  },
  {
    day: { en: "1 day ago", vi: "1 ngày trước" },
    picture: {
      rows: [".....", "..o..", ".ooo.", "..o..", "....."],
      ages: [2],
      setup: [12],
      ago: 1,
    },
  },
  {
    day: { en: "Today", vi: "Hôm nay" },
    picture: {
      rows: ["..o..", ".ooo.", "ooooo", ".ooo.", "..o.."],
      ages: [2],
      setup: [null],
    },
  },
];

/** The idea of the game, before all else: what happened, the task, the win. */
export const IDEA: readonly { name: DemoText; text: DemoText }[] = [
  {
    name: { en: "Each day", vi: "Mỗi ngày" },
    text: {
      en: "A drop's ink goes one cell farther each way.",
      vi: "Giọt mực loang thêm 1 ô về cả bốn phía.",
    },
  },
  {
    name: { en: "Today", vi: "Hôm nay" },
    text: {
      en: "The pale ink on the paper is today's ink.",
      vi: "Phần mực nhạt trên giấy là vệt mực hôm nay.",
    },
  },
  {
    name: { en: "Your task", vi: "Nhiệm vụ" },
    text: {
      en: "Find the cell where each drop fell.",
      vi: "Bạn tìm lại ô mà mỗi giọt mực đã rơi xuống.",
    },
  },
  {
    name: { en: "To win", vi: "Thắng khi" },
    text: {
      en: "The ink of your drops must cover exactly today's ink.",
      vi: "Mực từ các giọt bạn đặt phủ đúng vệt mực hôm nay.",
    },
  },
];

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Choose a drop, then tap the cell where it fell.",
  vi: "Chọn một giọt rồi chạm vào ô nó đã rơi xuống.",
};

export const DEMO = { rows: [".ooo.o", "oooooo", ".ooo.o"], ages: [2, 1] };
export const BOARD = paperOf(DEMO) as Paper;

/** What the hand taps: a cell, or drop `pick` under the board. */
type Tap = { cell: number } | { pick: number };

const TAPS: readonly { tap: Tap; ms: number }[] = [
  { tap: { pick: 1 }, ms: 700 },
  // One cell too far to the left: its ink runs onto clean paper.
  { tap: { cell: 10 }, ms: 2000 },
  { tap: { cell: 10 }, ms: 700 },
  { tap: { cell: 11 }, ms: 1200 },
  { tap: { cell: 8 }, ms: 2600 },
];

/** `isDown`: the hand presses. */
export type Shot = {
  tap: Tap;
  setup: Setup;
  chosen: number;
  ms: number;
  isDown?: boolean;
  solved?: boolean;
};

/** The hand is long on its way, so things wait for it (ms). */
const AIM_MS = 440;
const DOWN_MS = 120;

function shotsOf(taps: typeof TAPS): Shot[] {
  let game: Game = startOf(BOARD);
  let chosen = 0;
  const out: Shot[] = [];
  const show = (shot: Pick<Shot, "tap" | "ms" | "isDown" | "solved">) =>
    out.push({ ...shot, setup: game.setup, chosen });
  show({ tap: taps[0]?.tap ?? { pick: 0 }, ms: 900 });
  for (const { tap, ms } of taps) {
    show({ tap, ms: AIM_MS });
    show({ tap, isDown: true, ms: DOWN_MS });
    if ("pick" in tap) chosen = tap.pick;
    else {
      // As a tap on the board: a drop that lies there comes back.
      const { setup } = game;
      const there = setup.indexOf(tap.cell);
      game = change(
        game,
        there < 0
          ? placed(BOARD, setup, chosen, tap.cell)
          : without(setup, there),
      );
      chosen = chosenAfter(BOARD, setup, game.setup, chosen);
    }
    const solved = problemOf(BOARD, dropsOf(BOARD, game.setup)) === undefined;
    show({ tap, solved, ms });
  }
  return out;
}

export const SHOTS: readonly Shot[] = shotsOf(TAPS);

export type Rule = {
  text: DemoText;
  /** What was, then what is; or only one of them. */
  pictures: readonly Picture[];
  /** What is drawn over it: where ink never goes, the way it takes, the line
   * of days below. */
  sign?: "no" | "way" | "days";
  /** Only for a level that has it. */
  of?: "walls" | "overlap";
};

export const REACH_AGES = [1, 2, 3];

/** How far the ink of drop `n` goes: what one needs to find a cell. */
export const reachOf = (n: number): DemoText =>
  n > 1
    ? {
        en: "Drop {n} fell {n} days ago, so its ink went {n} cells.",
        vi: "Giọt số {n} rơi cách đây {n} ngày, loang xa {n} ô.",
      }
    : {
        en: "Drop 1 fell 1 day ago, so its ink went 1 cell.",
        vi: "Giọt số 1 rơi cách đây 1 ngày, loang xa 1 ô.",
      };

/** Picture `k`: its ink has gone `days` cells, and drop `no` lies there. */
type ReachShot = { k: number; days: number; no: number; ms: number };

/**
 * One picture after the other, each going on from the one before: it starts as
 * that one ended, its own drop falls, and the ink goes one cell farther.
 */
export const REACH_SHOTS: readonly ReachShot[] = REACH_AGES.flatMap(
  (age, k) => [
    ...(k > 0 ? [{ k, days: age - 1, no: age - 1, ms: 1000 }] : []),
    { k, days: age - 1, no: age, ms: 800 },
    // A look at each that is done, a long one at all of them.
    { k, days: age, no: age, ms: k < REACH_AGES.length - 1 ? 1300 : 3200 },
  ],
);

export const DAY: DemoText = { en: "Day {n}", vi: "Ngày {n}" };

const RULES: readonly Rule[] = [
  {
    text: {
      en: "Ink spreads up, down, left and right, never diagonally.",
      vi: "Mực loang lên, xuống, trái, phải, không loang chéo.",
    },
    pictures: [{ rows: [".o.", "ooo", ".o."], ages: [1], setup: [4] }],
    sign: "no",
  },
  {
    text: {
      en: "Walls hold the ink back, so it goes round them.",
      vi: "Tường chặn mực lại, nên mực loang vòng qua tường.",
    },
    pictures: [{ rows: ["ooo", "o#o"], ages: [4], setup: [3] }],
    sign: "way",
    of: "walls",
  },
  {
    text: {
      en: "Ink from two drops can cover the same cell.",
      vi: "Mực của hai giọt có thể phủ lên cùng một ô.",
    },
    pictures: [{ rows: ["ooooo"], ages: [1, 1], setup: [1, 3] }],
    of: "overlap",
  },
  {
    text: {
      en: "Pull the knob to look back; your answer stays the same.",
      vi: "Kéo núm để xem lại những ngày trước, đáp án không đổi.",
    },
    pictures: [
      { rows: ["ooo"], ages: [1], setup: [1] },
      { rows: ["ooo"], ages: [1], setup: [1], ago: 1 },
    ],
    sign: "days",
  },
];

/** Enough for any sample; a level that needs more shows the rule. */
const LOOK = 20_000;

/** Whether two drops of the solution cover the same cell. */
function hasOverlap(paper: Paper): boolean {
  const [drops] = search(paper, 1, LOOK).found;
  if (!drops) return true;
  const inked = drops.flatMap((d) => spread(paper, d.cell, d.age));
  return new Set(inked).size < inked.length;
}

/** The rules for what a level has; without a level, all of them. */
export function rulesOf(data: unknown): Rule[] {
  const paper = paperOf(data);
  const has = {
    walls: !paper || paper.cells.includes("#"),
    overlap: !paper || hasOverlap(paper),
  };
  return RULES.filter(({ of }) => !of || has[of]);
}

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Choose a cell", vi: "Chọn ô" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Place a drop, or take it back",
      vi: "Đặt giọt mực, hoặc lấy lại",
    },
  },
  {
    keys: ["1", "2", "3", "4"],
    text: { en: "Choose a drop by its days", vi: "Chọn giọt theo số ngày" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Undo", vi: "Hoàn tác" },
  },
];
