import type { Kind } from "../../help/drag.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import {
  AIR,
  after,
  COL,
  canMove,
  type HanoiData,
  isSettled,
  type Move,
  PEGS,
  placeOf,
  type State,
  topOf,
} from "./logic.ts";

// The pure part of the hanoi guide: a small tower the hand brings to its goal,
// with one wrong try, the rules, each with a strip, and the keys. The game's
// own logic moves the discs. No DOM, no i18n runtime.

/** Not a level: the largest disc stands in place from the start. */
export const DEMO: HanoiData = { start: "002", goal: "222" };

/** The hand's tries: two taps where there are two places to go to, one where
 * there is one, or a drag. */
type Try = { m: Move; by: "taps" | "tap" | "drag" };
export const TRIES: readonly Try[] = [
  { m: [0, 1], by: "taps" },
  { m: [0, 1], by: "drag" },
  { m: [0, 2], by: "tap" },
  { m: [1, 2], by: "taps" },
];
const HANDS: Record<Try["by"], readonly Kind[]> = {
  taps: ["tap", "tap"],
  tap: ["tap"],
  drag: ["start", "end"],
};
export const KINDS = TRIES.flatMap(({ by }) => HANDS[by]);
export const TAPS = TRIES.flatMap(({ m, by }) =>
  HANDS[by].map((_, i) => `p${m[i]}`),
);
/** The target each try begins with, and the one that brings its disc. */
const spans = TRIES.map(({ by }, i) => {
  const from = TRIES.slice(0, i).reduce((n, q) => n + HANDS[q.by].length, 0);
  return { from, to: from + HANDS[by].length - 1 };
});

/** How long the refused disc hangs there in red (ms). */
export const WRONG_MS = 1500;
/** The legs overlap, as on the board: across before it is all the way up, and
 * down before it is all the way across (ms). */
const UP_MS = 80;
const DOWN_MS = 140;

/** One leg of a disc's way: from tap `k` on, after `wait` ms, by (dx, dy). */
export type Leg = {
  k: number;
  wait: number;
  dx: number;
  dy: number;
  /** The hand drags the disc along. */
  pull?: boolean;
};
type Scene = {
  /** Each disc's legs, in order. */
  legs: Leg[][];
  /** The tap that lifts, the disc, and the two places it can go to. */
  ways: { k: number; disc: number; at: { x: number; y: number }[] }[];
  /** The tap that brings a disc onto a smaller one. */
  bad: { k: number; disc: number }[];
  /** The discs that get their tick, and the tap that brings it. */
  ticks: { k: number; disc: number }[];
  end: State;
};

function scene(): Scene {
  let s = DEMO.start;
  const out: Omit<Scene, "end"> = {
    legs: [...s].map(() => []),
    ways: [],
    bad: [],
    ticks: [],
  };
  TRIES.forEach(({ m, by }, i) => {
    const { from: up, to: down } = spans[i] ?? { from: 0, to: 0 };
    const disc = topOf(s, m[0]);
    const legs = out.legs[disc];
    if (!legs) return;
    const dy = AIR - placeOf(s, disc).y;
    const dx = (m[1] - m[0]) * COL;
    legs.push({ k: up, wait: 0, dx: 0, dy });
    if (by === "taps") {
      const pegs = Array.from({ length: PEGS }, (_, p) => p);
      const at = pegs.filter((p) => canMove(s, [m[0], p]));
      out.ways.push({ k: up, disc, at: at.map((p) => placeOf(s, disc, p)) });
    }
    const wait = by === "tap" ? UP_MS : 0;
    if (by === "drag") legs.push({ k: up, wait, dx, dy: 0, pull: true });
    else legs.push({ k: down, wait, dx, dy: 0 });
    if (!canMove(s, m)) {
      out.bad.push({ k: down, disc });
      legs.push({ k: down, wait: WRONG_MS, dx: -dx, dy: 0 });
      legs.push({ k: down, wait: WRONG_MS + DOWN_MS, dx: 0, dy: -dy });
      return;
    }
    const next = after(s, m);
    const fall = placeOf(next, disc).y - AIR;
    legs.push({ k: down, wait: wait + DOWN_MS, dx: 0, dy: fall });
    [...s].forEach((_, k) => {
      if (isSettled(next, DEMO.goal, k) && !isSettled(s, DEMO.goal, k))
        out.ticks.push({ k: down, disc: k });
    });
    s = next;
  });
  return { ...out, end: s };
}
export const SCENE = scene();

/** Each landing stands for a moment; the refused disc hangs, then goes back. */
export const PAUSE: readonly Band[] = TRIES.map((_, i) => {
  const k = spans[i]?.to ?? 0;
  const isBad = SCENE.bad.some((b) => b.k === k);
  const rest = isBad ? WRONG_MS + 700 : i === TRIES.length - 1 ? 1000 : 500;
  return { from: k, to: k, rest };
});

/** Two discs, and the first two pegs; `up`: the one in the air, over peg
 * `over` or between two. */
export type Strip = {
  s: State;
  up?: number;
  over?: number;
  look: "go" | "bad" | "ways" | "tick";
};

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "Only the top disc of a peg can move.",
      vi: "Chỉ đĩa trên cùng của cọc mới chuyển được.",
    },
    strip: { s: "00", up: 0, over: 0, look: "go" },
  },
  {
    text: {
      en: "A disc never lies on a smaller one.",
      vi: "Đĩa không được nằm trên đĩa nhỏ hơn.",
    },
    strip: { s: "10", up: 1, over: 1, look: "bad" },
  },
  {
    text: {
      en: "Two places to go? Choose one of the dashed outlines.",
      vi: "Có hai chỗ đặt được thì chọn một viền nét đứt.",
    },
    strip: { s: "21", up: 0, over: 0.5, look: "ways" },
  },
  {
    text: {
      en: "A tick: this disc is in its place, as in the goal.",
      vi: "Dấu tích: đĩa này đã đúng chỗ như hình đích.",
    },
    strip: { s: "10", look: "tick" },
  },
];

/** The instruction: the two ways to move a disc, and the goal. */
export const TEXT: DemoText = {
  en: "Tap or drag discs to other pegs until they match the goal.",
  vi: "Chạm hoặc kéo đĩa sang cọc khác, xếp giống hình đích.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["1", "2", "3"],
    text: {
      en: "Move the top disc of that peg",
      vi: "Chuyển đĩa trên cùng của cọc đó",
    },
  },
  {
    keys: ["←", "→"],
    text: { en: "Choose a peg", vi: "Chọn cọc" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Move the disc there", vi: "Chuyển đĩa ở đó" },
  },
  {
    keys: ["Esc"],
    text: { en: "Put the lifted disc back", vi: "Đặt lại đĩa đang nhấc" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last move back", vi: "Lùi lại một nước" },
  },
];
