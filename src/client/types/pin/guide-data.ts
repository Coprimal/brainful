import { boardOf, pull } from "../../../core/types/pin-sim.ts";
import { keyOf, study } from "../../../core/types/pin-solve.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import { glideEase } from "../../help/tap.ts";
import {
  advance,
  type Board,
  isAwake,
  newBoard,
  type PinData,
  pullPin,
  TICK,
} from "./logic.ts";
import { gripOf, HEIGHT, WIDTH } from "./places.ts";

// The pure part of the pin guide: the demo's board (not a level), its play by
// the game's own rules, tick by tick, where the hand is then, and the rules in
// words. No DOM.

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Press a pin to pull it: the acorn must reach the basket.",
  vi: "Nhấn vào chốt để rút, sao cho hạt dẻ rơi vào giỏ.",
};

// ---- The demo. ----

export const DEMO: PinData = {
  things: ["..w", ".ag", "..f"],
  pins: ["..l", ".rd", "..l"],
  basket: 1,
};
/** The acorn goes first, down to the fire. */
export const WRONG: readonly number[] = [1];
export const RIGHT: readonly number[] = [0, 1, 2, 3];

const ticks = (ms: number) => Math.round(ms / TICK);
/** Until the first pull of a try, and from one that lies still to the next. */
const LOOK = ticks(1000);
const NEXT = ticks(560);
/** From the burnt acorn to Play again, and from the win until all fades. */
const LOST = ticks(800);
const HOLD = ticks(1400);
export const FADE = ticks(250);
/** The hand: a glide, down on the ring and up again, and a tap's ripple. */
const GLIDE = ticks(360);
const PRESS = ticks(110);
const RIPPLE = ticks(420);

/** A press at a tick and when the hand starts to go there; `pin` null: on
 * Play again. */
type Press = {
  tick: number;
  from: number;
  x: number;
  y: number;
  pin: number | null;
};
export type Film = {
  readonly presses: Press[];
  /** The tick at which all fades; at `end` + FADE it starts over. */
  end: number;
  board: Board;
  tick: number;
};

/**
 * Plays on to a tick, or from the start when that is already over. True: a pin
 * was pulled or put back.
 */
export function playTo(film: Film, tick: number): boolean {
  let isNew = tick < film.tick;
  if (isNew) {
    film.board = newBoard(DEMO);
    film.tick = 0;
  }
  for (; film.tick < tick; film.tick++) {
    const press = film.presses.find((p) => p.tick === film.tick);
    if (press) {
      isNew = true;
      if (press.pin === null) film.board = newBoard(DEMO);
      else pullPin(film.board, press.pin);
    }
    advance(film.board);
  }
  return isNew;
}

/** The wrong pull, then the right ones: played once, to know when all lies
 * still. It stands at its end. */
export function filmOf(): Film {
  const film: Film = { presses: [], end: 0, board: newBoard(DEMO), tick: 0 };
  const press = (wait: number, pin: number | null) => {
    const tick = film.tick + wait;
    const [x, y] =
      pin === null ? [WIDTH / 2, HEIGHT / 2] : gripOf(film.board.places, pin);
    film.presses.push({ tick, from: tick - PRESS - GLIDE, x, y, pin });
    playTo(film, tick + 1);
    while (isAwake(film.board)) playTo(film, film.tick + 1);
  };
  const play = (pulls: readonly number[]) => {
    for (const [i, pin] of pulls.entries()) press(i ? NEXT : LOOK, pin);
  };
  play(WRONG);
  press(LOST, null);
  play(RIGHT);
  film.end = film.tick + HOLD;
  playTo(film, film.end);
  return film;
}

/** Where the hand comes in from. */
const IN = { x: 300, y: 420 };

/** The hand at a tick; `down`: how far, 0 to 1; `ripple`: how far that of its
 * last press has spread, or -1. */
export function handAt({ presses }: Film, at: number) {
  let [{ x, y }, down, ripple] = [IN, 0, -1];
  let on: Press | undefined;
  for (const press of presses) {
    if (at < press.from) break;
    const k = glideEase((at - press.from) / GLIDE);
    x += (press.x - x) * k;
    y += (press.y - y) * k;
    const off = (at - press.tick) / PRESS;
    if (Math.abs(off) < 1) down = Math.cos((off * Math.PI) / 2);
    if (at >= press.tick) on = press;
  }
  if (on && at < on.tick + RIPPLE) ripple = (at - on.tick) / RIPPLE;
  return { x, y, down, ripple, on };
}

// ---- The rules. ----

export type Rule = {
  of: "pull" | "water" | "fire" | "gems" | "both";
  text: DemoText;
};

const PULL: Rule = {
  of: "pull",
  text: {
    en: "Pull a pin, and all that lies in its room falls down.",
    vi: "Rút chốt nào thì mọi thứ trong phòng đó rơi xuống.",
  },
};
const WATER: Rule = {
  of: "water",
  text: {
    en: "Put out fire with water, one for one: both are gone.",
    vi: "Mỗi phần nước dập một ngọn lửa rồi cả hai cùng mất.",
  },
};
const FIRE: Rule = {
  of: "fire",
  text: {
    en: "Keep fire away: it burns the acorn, and the basket too.",
    vi: "Tránh lửa: lửa đốt cháy hạt dẻ và giỏ.",
  },
};
const GEMS: Rule = {
  of: "gems",
  text: {
    en: "Take every gem before the acorn falls into the basket.",
    vi: "Lấy hết ngọc rồi mới để hạt dẻ rơi vào giỏ.",
  },
};
const GEMS_ALONE: Rule = {
  of: "gems",
  text: {
    en: "Take every gem first. A gem in the basket counts too.",
    vi: "Lấy hết ngọc trước. Ngọc rơi vào giỏ cũng tính.",
  },
};
const BOTH: Rule = {
  of: "both",
  text: {
    en: "With both pins of a room out, all falls straight down.",
    vi: "Rút cả hai chốt của phòng thì mọi thứ rơi thẳng xuống.",
  },
};

/** Whether a gem can fall into the basket before the acorn, and it still wins. */
function takesGemsAlone(d: PinData): boolean {
  const b = boardOf(d);
  const all = study(d);
  return [...all.values()].some(({ state }) =>
    b.pins.some((_, pin) => {
      const next = pull(b, state, pin);
      return (
        next?.steps.some(
          (s) => s.to === null && s.taken > 0 && !s.moved.includes("a"),
        ) && all.get(keyOf(next.state))?.win
      );
    }),
  );
}

/** The rules for what a level has; all of them without a level. */
export function rulesOf(d?: PinData): Rule[] {
  if (!d) return [PULL, WATER, FIRE, GEMS_ALONE, BOTH];
  const things = d.things.join("");
  return [
    PULL,
    ...(things.includes("w") ? [WATER] : []),
    ...(things.includes("f") ? [FIRE] : []),
    takesGemsAlone(d) ? GEMS_ALONE : GEMS,
    ...(/[LR]/.test(d.pins.join("")) ? [BOTH] : []),
  ];
}

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  { keys: ["←", "→"], text: { en: "Choose a pin", vi: "Chọn chốt" } },
  { keys: ["Space", "Enter"], text: { en: "Pull it", vi: "Rút chốt" } },
  {
    keys: ["Backspace"],
    text: { en: "Take back the last pull", vi: "Lùi lại một lần rút" },
  },
];
