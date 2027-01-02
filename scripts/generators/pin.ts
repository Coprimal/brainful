// Makes boards of Pull the Pin: rooms, pins and things are drawn at random and
// then changed bit by bit, while it gets less likely that somebody who pulls
// the pins in any order wins. How hard a board is comes from that share and
// from the pulls that the shortest way takes.
import { canonical } from "../../src/core/canonical.ts";
import { Ranked } from "../../src/core/level.ts";
import {
  boardOf,
  COLS,
  check,
  levelProblem,
  MAX_ROWS,
  MIN_ROWS,
  type PinData,
  pull,
  type Step,
} from "../../src/core/types/pin-sim.ts";
import {
  direct,
  flaw,
  keyOf,
  type Study,
  shortest,
  study,
} from "../../src/core/types/pin-solve.ts";
import type { Generator } from "../level-generator.ts";
import { between, improve, type Range } from "./room-kit.ts";

type Shape = {
  pins: Range;
  /** Pins of the first draw: a small board that can be won is found sooner. */
  drawn: Range;
  pulls: Range;
  /** Of all orders of pulls, the share that wins. */
  luck: readonly [least: number, most: number];
  effort: Range;
  /** A board is not made harder than an effort drawn from here. */
  target: Range;
  /** Tries to make it harder. */
  changes: number;
  /** The most luck of who sees one fall ahead. */
  looking: number;
  /** The fewest fires put out and gems that fall into the basket. */
  detours: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  // At most three of four random orders win; 4 pins give too few boards for less.
  easy: {
    pins: [4, 4],
    drawn: [4, 4],
    pulls: [3, 4],
    luck: [0.1, 0.75],
    effort: [0, 1_400],
    target: [0, 0],
    changes: 0,
    looking: 1,
    detours: 0,
  },
  medium: {
    pins: [5, 7],
    drawn: [5, 7],
    pulls: [4, 7],
    luck: [0.01, 0.05],
    effort: [1_700, 2_600],
    target: [1_700, 2_600],
    changes: 60,
    looking: 0.35,
    detours: 1,
  },
  hard: {
    pins: [8, 10],
    drawn: [6, 8],
    pulls: [7, 10],
    luck: [0, 0.01],
    effort: [2_750, 9_999],
    target: [2_800, 4_200],
    changes: 500,
    looking: 0.2,
    detours: 2,
  },
};

const PROMPTS = {
  one: "Pull the pins in the right order: the acorn takes the gem and falls into the basket.",
  more: "Pull the pins in the right order: the acorn takes every gem and falls into the basket.",
};

const PER_PULL = 100;
const PER_LUCK = 1_000;
/** What a thing or a pin that is not needed takes off while a board changes. */
const PER_IDLE = 400;
/** The same for each pin and each pull too few: more, so that a pin may come in idle. */
const PER_MISSING = 700;

/** Few boards can be won: so many are drawn for one that can. */
const DRAWS = 600;

const ROOMS = "dlrLR";
const THINGS = ".agwf";

const pick = <T>(next: () => number, list: ArrayLike<T>): T =>
  list[Math.floor(next() * list.length)];

const put = (rows: readonly string[], at: number, c: string): string[] => {
  const all = rows.join("");
  const then = all.slice(0, at) + c + all.slice(at + 1);
  return rows.map((_, y) => then.slice(y * COLS, (y + 1) * COLS));
};

const pinCount = (pins: readonly string[]): number =>
  [...pins.join("")].reduce(
    (sum, c) => sum + (c === "." ? 0 : "LR".includes(c) ? 2 : 1),
    0,
  );

/** Some rooms with their ways, and things in them; often no playable board. */
function drawn(next: () => number, { drawn: [least, most] }: Shape): PinData {
  const height = between(next, [MIN_ROWS, MAX_ROWS]);
  const wanted = between(next, [least, most]);
  const rows = Array.from({ length: height }, () => ".".repeat(COLS));
  let pins = rows;
  // From the ground up, so that each way has a room to lead to.
  for (let at = height * COLS - 1; at >= 0; at--) {
    const col = at % COLS;
    const isBuilt = (to: number) =>
      to >= 0 &&
      to < COLS &&
      (at >= (height - 1) * COLS ||
        pins.join("")[at - col + COLS + to] !== ".");
    const fitting = [...ROOMS].filter(
      (c) =>
        ("lr".includes(c) || isBuilt(col)) &&
        (!"lL".includes(c) || isBuilt(col - 1)) &&
        (!"rR".includes(c) || isBuilt(col + 1)),
    );
    const left = wanted - pinCount(pins);
    if (left <= 0 || fitting.length === 0) break;
    if (next() < 0.6) pins = put(pins, at, pick(next, fitting));
  }
  let things = rows;
  const rooms = [...pins.join("")].flatMap((c, i) => (c === "." ? [] : [i]));
  for (const at of rooms) things = put(things, at, pick(next, THINGS));
  if (rooms.length > 0) {
    things = things.map((line) => line.replaceAll("a", "."));
    things = put(things, pick(next, rooms), "a");
  }
  return { things, pins, basket: Math.floor(next() * COLS) };
}

/** The board with one thing, one room or the basket changed. */
function changed(next: () => number, d: PinData, pins: number): PinData {
  let at = Math.floor(next() * d.pins.length * COLS);
  let draw = next();
  if (pinCount(d.pins) < pins && next() < 0.5) {
    // A room or a pin more.
    draw = 0.1;
    at = pick(
      next,
      [...d.pins.join("")].flatMap((c, i) => ("LR".includes(c) ? [] : [i])),
    );
  }
  if (draw < 0.1) return { ...d, basket: Math.floor(next() * COLS) };
  if (draw < 0.4) {
    const isNew = d.pins.join("")[at] === ".";
    return {
      ...d,
      pins: put(d.pins, at, pick(next, ROOMS)),
      things: isNew ? put(d.things, at, pick(next, THINGS)) : d.things,
    };
  }
  if (draw < 0.5)
    return {
      ...d,
      pins: put(d.pins, at, "."),
      things: put(d.things, at, "."),
    };
  if (draw < 0.75)
    return { ...d, things: put(d.things, at, pick(next, THINGS)) };
  const other = Math.floor(next() * d.pins.length * COLS);
  const all = d.things.join("");
  return {
    ...d,
    things: put(put(d.things, at, all[other]), other, all[at]),
  };
}

/**
 * How many pins are there for nothing: no winning order needs them, and to pull
 * them never spoils anything.
 */
function idlePins(d: PinData, all: Study): number {
  const board = boardOf(d);
  const fates = [...all.values()].filter(({ win }) => win);
  return board.pins.filter(
    (_, pin) =>
      fates.some(({ state }) => state.out === "solved" && state.pins[pin]) &&
      fates.every(({ state }) => {
        const then = pull(board, state, pin);
        return !then || all.get(keyOf(then.state))?.win;
      }),
  ).length;
}

/**
 * The share of winning orders for who sees one fall ahead: they never make a
 * pull that loses the acorn or a gem at once, and they make the one that wins.
 */
function lookingLuck(d: PinData, all: Study): number {
  const board = boardOf(d);
  const lucks = new Map<string, number>();
  // Each state comes after all that it leads to.
  for (const [key, { state }] of all) {
    const thens = board.pins.flatMap((_, pin) => pull(board, state, pin) ?? []);
    const isWon =
      state.out === "solved" ||
      thens.some((then) => then.state.out === "solved");
    const left = thens.filter(
      (then) =>
        then.state.out === "play" &&
        !then.steps.some(
          ({ to, col, moved }) =>
            to === null && col !== board.basket && moved.includes("g"),
        ),
    );
    const sum = left.reduce(
      (sum, then) => sum + (lucks.get(keyOf(then.state)) ?? 0),
      0,
    );
    lucks.set(key, isWon ? 1 : sum / Math.max(1, left.length));
  }
  return lucks.get(keyOf(board.start)) ?? 0;
}

/** What falls at one pull, and what comes of it. */
const fallOf = (steps: readonly Step[]) =>
  steps.map(({ moved, to, putOut, taken }) => [
    [...moved].sort().join(""),
    to === null,
    putOut,
    taken,
  ]);

/**
 * What falls on the way, whatever order it falls in, and how often a fire is
 * put out or a gem falls into the basket: all that is more than to let the gems
 * fall to the acorn.
 */
function fallsOf(d: PinData, way: readonly number[]) {
  const board = boardOf(d);
  let state = board.start;
  let detours = 0;
  const falls: string[] = [];
  for (const pin of way) {
    const then = pull(board, state, pin);
    if (!then) break;
    for (const { putOut, taken, to } of then.steps)
      detours += putOut + (to === null ? taken : 0);
    falls.push(canonical(fallOf(then.steps)));
    state = then.state;
  }
  return { detours, falls: canonical(falls.sort()) };
}

/** The effort and what it is made of; null without a way to win. */
function rated(d: PinData) {
  const all = study(d);
  const board = boardOf(d);
  const fate = all.get(keyOf(board.start));
  if (!fate?.win) return null;
  const firsts = board.pins.map((_, pin) => pull(board, board.start, pin));
  return {
    effort: Math.round(
      PER_PULL * fate.pulls - PER_LUCK * Math.log10(fate.luck),
    ),
    luck: fate.luck,
    pulls: fate.pulls,
    idle: idlePins(d, all),
    wrong: firsts.filter((then) => then && !all.get(keyOf(then.state))?.win)
      .length,
    all,
  };
}

/** Left and right changed. */
const mirrored = ({ things, pins, basket }: PinData): PinData => ({
  things: things.map((line) => [...line].reverse().join("")),
  pins: pins.map((line) =>
    [...line]
      .reverse()
      .map((c) => "lrLR"["rlRL".indexOf(c)] ?? c)
      .join(""),
  ),
  basket: COLS - 1 - basket,
});

/** Moved to the left as far as the rooms and the basket allow. */
function toTheLeft(d: PinData): PinData {
  if (d.basket === 0 || d.pins.some((line) => line[0] !== ".")) return d;
  const moved = (line: string) => `${line.slice(1)}.`;
  return toTheLeft({
    things: d.things.map(moved),
    pins: d.pins.map(moved),
    basket: d.basket - 1,
  });
}

/** The lesser text of the board and its mirror image. */
const same = (data: unknown): string =>
  [data as PinData, mirrored(data as PinData)]
    .map((d) => canonical(toTheLeft(d)))
    .sort()[0];

/**
 * What the board plays like: which orders of pulls win, whatever falls and
 * wherever. With so few pins as on an easy board most would be alike, so there
 * it tells what falls at each pull as well. `names` gives each text a short name.
 */
function gameOf(
  d: PinData,
  all: Study,
  names: Map<string, number>,
  aim: Ranked,
): number {
  const board = boardOf(d);
  const games = new Map<string, number>();
  let game = 0;
  // Each state comes after all that it leads to, and the start is the last one.
  for (const [key, { state }] of all) {
    const pulls = board.pins.flatMap((_, pin) => {
      const then = pull(board, state, pin);
      const falls = then && aim === "easy" ? fallOf(then.steps) : [];
      return then ? [canonical([falls, games.get(keyOf(then.state))])] : [];
    });
    const text = canonical([state.out === "solved", pulls.sort()]);
    game = names.get(text) ?? names.size;
    names.set(text, game);
    games.set(key, game);
  }
  return game;
}

const isIn = (n: number, [least, most]: Range): boolean =>
  n >= least && n <= most;

/** How near a board is to its shape, as the effort of `improve`. */
function scoreOf(d: PinData, { pins, pulls }: Shape): number | null {
  const count = pinCount(d.pins);
  if (count > pins[1] || d.pins[0] === ".".repeat(COLS)) return null;
  if (levelProblem(d)) return null;
  const found = rated(d);
  if (!found) return null;
  return (
    found.effort -
    PER_IDLE * found.idle -
    PER_MISSING * Math.max(0, pulls[0] - found.pulls) -
    PER_MISSING * Math.max(0, pins[0] - count)
  );
}

export const maker = (): Generator => {
  const names = new Map<string, number>();
  /** What the boards so far play like, hand-made ones too. */
  const games = new Set<number>();
  /** The falls that win them. */
  const ways = new Set<string>();
  return {
    make(next, aim) {
      const pins = between(next, SHAPES[aim].pins);
      const shape: Shape = { ...SHAPES[aim], pins: [pins, pins] };
      let data = drawn(next, shape);
      let effort = scoreOf(data, shape);
      for (let n = DRAWS; n > 0 && (effort === null || flaw(data)); n--) {
        data = drawn(next, shape);
        effort = scoreOf(data, shape);
      }
      if (effort === null || flaw(data))
        return { no: "no board to start from" };
      // Anywhere in the band, so that the boards spread.
      const target = between(next, shape.target);
      data = improve(
        next,
        { room: data, effort },
        {
          steps: shape.changes,
          target,
          change: (next, room) => changed(next, room, pins),
          measure: (room) => {
            const score = scoreOf(room, shape);
            return score === null ? null : { room, effort: score };
          },
          isFair: (room) => !flaw(room),
        },
      );
      if (pinCount(data.pins) < pins) return { no: "too few pins" };
      const found = rated(data);
      const way = shortest(data);
      if (!found || !way || !check(data, way).ok) return { no: "no way" };
      if (found.idle > 0) return { no: "a pin for nothing" };
      const [least, most] = shape.luck;
      if (found.luck < least || found.luck > most)
        return { no: "the luck of another band" };
      if (!isIn(found.pulls, shape.pulls) || !isIn(found.effort, shape.effort))
        return { no: "the effort of another band" };
      if (direct(data) !== (aim === "easy"))
        return { no: aim === "easy" ? "not direct" : "direct" };
      // Of 4 pins there are too few boards to ask that of the easy ones as well.
      if (aim !== "easy" && found.wrong === 0)
        return { no: "any first pull will do" };
      const looking = lookingLuck(data, found.all);
      if (looking > shape.looking) return { no: "one fall ahead is enough" };
      const { detours, falls } = fallsOf(data, way);
      if (detours < shape.detours) return { no: "too straight" };
      if (flaw(data)) return { no: "a flaw" };
      const game = gameOf(data, found.all, names, aim);
      if (games.has(game) || ways.has(falls))
        return { no: "plays like another" };
      games.add(game);
      ways.add(falls);
      const all = data.things.join("");
      const gems = all.split("g").length - 1;
      return {
        data,
        effort: found.effort,
        prompt: gems === 1 ? PROMPTS.one : PROMPTS.more,
        facts: {
          pins,
          pulls: found.pulls,
          "pins to leave alone": pins - found.pulls,
          "luck in 10,000": Math.round(found.luck * 10_000),
          gems,
          detours,
          "luck in 10,000 when looking one fall ahead": Math.round(
            looking * 10_000,
          ),
          "first pulls that are wrong": found.wrong,
        },
      };
    },
    same,
    effortOf(data) {
      const found = rated(data as PinData);
      if (!found) throw new Error("pin: no way to win");
      return found.effort;
    },
    known(data) {
      const d = data as PinData;
      for (const aim of Ranked.options)
        games.add(gameOf(d, study(d), names, aim));
      ways.add(fallsOf(d, shortest(d) ?? []).falls);
    },
  };
};
