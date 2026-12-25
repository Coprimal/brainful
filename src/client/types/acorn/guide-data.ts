import { HEIGHT, WIDTH } from "../../../core/types/acorn-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { glideEase } from "../../help/tap.ts";
import {
  type AcornData,
  AWAY,
  act,
  advance,
  type Board,
  type Move,
  newBoard,
  placeOf,
  restart,
  ropeAt,
} from "./logic.ts";

// The pure part of the acorn guide: the demo's board (not a level), its play
// by the game's own rules, tick by tick, where the hand is then, and the rules
// in words. No DOM.

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Press a rope to cut it: the acorn must reach the basket.",
  vi: "Nhấn vào dây để cắt, sao cho hạt dẻ rơi vào giỏ.",
};

// ---- The demo. ----

export const DEMO: AcornData = {
  ropes: [
    [280, 40, 197],
    [160, 20, 204],
  ],
  rings: [],
  bubbles: [],
  fans: [],
  gems: [[120, 240]],
  basket: [180, 440],
  // On the way back: the middle of the ticks that win, 141 to 286.
  solution: [
    [0, "c0"],
    [214, "c1"],
  ],
};
/** The second cut while the acorn still swings away: beside the basket. */
export const WRONG: readonly Move[] = [
  [0, "c0"],
  [74, "c1"],
];

/** Ticks before the first cut of a try, and from the fall to Play again. */
const LOOK = 150;
const LOST = AWAY + 110;
/** After the win: until the check shows, and until all fades for a new round. */
const LANDS = 60;
const HOLD = 320;
export const FADE = 36;
/** The hand: a glide, down on the rope and up again, and a tap's ring. */
const GLIDE = 52;
const PRESS = 16;
const RING = 60;

/** A cut at a tick, there on the rope, and when the hand starts to go there;
 * `again`: no cut but the press on Play again. */
type Cut = {
  tick: number;
  from: number;
  x: number;
  y: number;
  again?: boolean;
};
export type Film = {
  readonly cuts: Cut[];
  /** The ticks at which the check shows and all fades; at `end` + FADE it
   * starts over. */
  won: number;
  end: number;
  board: Board;
  tick: number;
};

/**
 * Plays on to a tick, or from the start when that is already over; the hand
 * cuts the rope it is on. True: more has changed than the places.
 */
export function playTo(film: Film, tick: number): boolean {
  let isNew = tick < film.tick;
  if (isNew) {
    film.board = newBoard(DEMO);
    film.tick = 0;
  }
  for (; film.tick < tick; film.tick++) {
    const cut = film.cuts.find((c) => c.tick === film.tick);
    if (cut?.again) film.board = restart(film.board);
    const hit = cut && !cut.again && ropeAt(film.board.chains, [cut.x, cut.y]);
    if (hit) act(film.board, hit);
    const news = advance(film.board);
    if (cut || news.length > 0) isNew = true;
  }
  return isNew;
}

/** The wrong cut, then the right one: played once, to know where the ropes
 * are when they are cut. It stands at its end. */
export function filmOf(): Film {
  const film: Film = {
    cuts: [],
    won: 0,
    end: 0,
    board: newBoard(DEMO),
    tick: 0,
  };
  const play = (moves: readonly Move[]) => {
    for (const [wait, action] of moves) {
      const before = film.tick;
      playTo(film, before + (wait || LOOK));
      const { tick } = film;
      const [x, y] = placeOf(film.board, action) ?? [0, 0];
      // To a swinging rope it goes at once, and waits there for the moment.
      const from = wait ? before + PRESS / 2 : tick - PRESS - GLIDE;
      film.cuts.push({ tick, from, x, y });
    }
    // No rope is left, so it always ends.
    while (film.board.phase === "play") playTo(film, film.tick + 1);
  };
  play(WRONG);
  playTo(film, film.tick + LOST);
  const { tick } = film;
  const [x, y] = [WIDTH / 2, HEIGHT / 2];
  film.cuts.push({ tick, from: tick - PRESS - GLIDE, x, y, again: true });
  play(DEMO.solution);
  film.won = film.tick + LANDS;
  film.end = film.tick + HOLD;
  playTo(film, film.end);
  return film;
}

/** Where the hand comes in from. */
const IN = { x: 300, y: 400 };

/** The hand at a tick; `press`: how far down, 0 to 1; `ring`: how far the ring
 * of its last cut has spread, or -1. */
export function handAt({ cuts }: Film, at: number) {
  let [{ x, y }, press, ring] = [IN, 0, -1];
  let on: Cut | undefined;
  for (const cut of cuts) {
    if (at < cut.from) break;
    const k = glideEase((at - cut.from) / GLIDE);
    x += (cut.x - x) * k;
    y += (cut.y - y) * k;
    const off = (at - cut.tick) / PRESS;
    if (Math.abs(off) < 1) press = Math.cos((off * Math.PI) / 2);
    if (at >= cut.tick) on = cut;
  }
  if (on && at < on.tick + RING) ring = (at - on.tick) / RING;
  return { x, y, press, ring, cut: on };
}

// ---- The rules. ----

/** A rule; `of`: shown only for a level that has such a thing. */
export type Rule = {
  of: "ropes" | "gems" | "rings" | "bubbles" | "fans";
  text: DemoText;
};

const RULES: readonly Rule[] = [
  {
    of: "ropes",
    text: {
      en: "Cut at any moment: in a swing it keeps its speed.",
      vi: "Cắt lúc nào cũng được: đang lắc thì nó bay theo đà.",
    },
  },
  {
    of: "gems",
    text: {
      en: "Take every gem first. Only then does the basket open.",
      vi: "Lấy hết các viên ngọc thì giỏ mới mở.",
    },
  },
  {
    of: "rings",
    text: {
      en: "A ring catches the acorn with a new rope.",
      vi: "Hạt dẻ lọt vào vòng thì được giữ lại bằng dây mới.",
    },
  },
  {
    of: "bubbles",
    text: {
      en: "A bubble lifts the acorn. Press the bubble to pop it.",
      vi: "Bong bóng nâng hạt dẻ lên. Nhấn vào thì nó vỡ.",
    },
  },
  {
    of: "fans",
    text: {
      en: "Press a fan to blow the acorn along.",
      vi: "Nhấn vào quạt để thổi hạt dẻ đi.",
    },
  },
];

/** The rules for what a level has; all of them without a level. */
export const rulesOf = (data?: AcornData): Rule[] =>
  RULES.filter(({ of }) => !data || data[of].length > 0);

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "→"],
    text: {
      en: "Choose a rope, bubble or fan",
      vi: "Chọn dây, bong bóng hoặc quạt",
    },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Cut, pop or blow", vi: "Cắt, làm vỡ hoặc thổi" },
  },
  {
    keys: ["Backspace"],
    text: {
      en: "Back to where it last hung still",
      vi: "Quay về lúc hạt dẻ đứng yên",
    },
  },
];
