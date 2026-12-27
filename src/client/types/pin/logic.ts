import {
  boardOf,
  count,
  type Board as Layout,
  type PinData,
  pull,
  type State,
  type Step,
} from "../../../core/types/pin-sim.ts";
import { keyOf, type Study } from "../../../core/types/pin-solve.ts";
import {
  gripOf,
  type Kind,
  type Place,
  type Places,
  placesOf,
  SIZE,
  spotOf,
} from "./places.ts";

// The pure part of the "pin" board: one play, and all that the board shows of
// it, tick by tick. A pull settles in the rules at once; its steps wait in a
// queue, and the picture plays them one by one. No DOM, no i18n, no chance and
// no clock of its own, so the same pulls always give the same pictures.

export type { PinData };

/** One tick (ms). */
export const TICK = 8;
const ticks = (ms: number) => Math.round(ms / TICK);
const DT = TICK / 1000;

// ---- What is drawn. ----

/** `ox` and the like: the same one tick ago, for the frames in between. */
type Body = { x: number; y: number; ox: number; oy: number };

export type Solid = Body & {
  readonly kind: Kind;
  /** Its turn in degrees, clockwise. */
  a: number;
  oa: number;
  /** Ticks left of the bounce of its landing, and how high that goes. */
  hop: number;
  high: number;
  /** Taken or put out: it fades. */
  isGone: boolean;
  /** 1 to 0. */
  seen: number;
  isBurnt: boolean;
};

export type Drop = Body & { r: number; isSeen: boolean };

/** One small round cloud. */
export type Puff = {
  readonly look: "steam" | "smoke" | "gem" | "win";
  x: number;
  y: number;
  /** How far it drifts, its size and the ticks it lasts. */
  dx: number;
  dy: number;
  r: number;
  life: number;
  age: number;
};

/** How high the water stands in a room. */
type Pool = { h: number; oh: number };

/** All that lies in a room, or on the ground in one column. */
export type Heap = {
  /** Null: the ground. */
  readonly room: number | null;
  readonly col: number;
  /** In the order of their places. */
  solids: Solid[];
  water: number;
};

// ---- A fall. ----

type Leg = { a: Place; b: Place; long: number; slope: number };
/** One thing or drop on its way. */
type Way = {
  body: Solid | Drop;
  legs: Leg[];
  leg: number;
  /** How far along this leg. */
  at: number;
  v: number;
  /** Seconds until it starts. */
  wait: number;
  isDone: boolean;
  /** The drop with which the water counts as being there. */
  isWater: boolean;
};
type Fall = {
  step: Step;
  goal: Heap;
  solids: Solid[];
  water: number;
  /** Empty with less motion: then all is there when `left` is over. */
  ways: Way[];
  left: number;
};

/** A solution being shown: how long all has stood still. */
type Film = { readonly pulls: readonly number[]; stood: number };

export type Board = {
  readonly data: PinData;
  readonly layout: Layout;
  readonly places: Places;
  /** The rules' state, always ahead of the picture. */
  state: State;
  /** What `verify` takes. */
  pulls: number[];
  /** All that is no water, in the order of the rooms at the start. */
  solids: Solid[];
  rooms: Heap[];
  /** By column. */
  ground: Heap[];
  pools: Pool[];
  drops: Drop[];
  puffs: Puff[];
  /** The steps still to be shown; `isFirst`: of a pull. */
  queue: (Step & { isFirst: boolean })[];
  now: Fall | null;
  /** How fast it falls: more than 1 while the next pull waits. */
  rate: number;
  /** Ticks from the last landing until the end is shown. */
  left: number;
  /** Won or lost, and that has been seen. */
  isEnded: boolean;
  /** The pin that a hint has marked. */
  hint: number | null;
  /** The states, by `keyOf`, where a hint was shown: there it stays free. */
  hinted: ReadonlySet<string>;
  film: Film | null;
  /** Where the film presses, for so many more ticks. */
  press: { x: number; y: number; left: number };
};

const G = 1150;
const SLOWEST = 55;
const FASTEST = 760;
const HURRY = 5;
/** Drops of one water, and the one with which it is there. */
export const DROPS = 15;
const WET = 4;
/** Degrees that it rolls over a way as long as its own size. */
const ROLL: Record<Kind, number> = { a: 50, g: 30, f: 0 };
/** What falls first. */
const ORDER: Record<Kind, number> = { g: 0, f: 1, a: 2 };
const HOP = ticks(330);
const FADE = ticks(160);
/** With less motion: from one step to the next. */
const JUMP = ticks(200);
const WON = ticks(250);
const LOST = ticks(550);
/** The film: a rest before a pull, the press before and after it, the end. */
const STAND = ticks(640);
const PRESS = ticks(160);
const PRESSED = ticks(80);
const AGAIN = ticks(1600);

const levelOf = (water: number) => (water > 0 ? 12 + 11 * water : 0);

/** A board at the start; with `film` it makes these pulls, over and over. */
export function newBoard(
  data: PinData,
  film: readonly number[] | null = null,
): Board {
  const layout = boardOf(data);
  const places = placesOf(layout, data.pins.length);
  const solids: Solid[] = [];
  const rooms = layout.start.rooms.map((has, room): Heap => {
    const heap: Heap = { room, col: 0, solids: [], water: count(has, "w") };
    for (const kind of [...has].filter((c): c is Kind => c !== "w")) {
      const [x, y] = spotOf(places, room, 0, heap.solids.length, kind);
      heap.solids.push({
        ...{ kind, x, y, ox: x, oy: y, a: 0, oa: 0 },
        ...{ hop: 0, high: 0, isGone: false, seen: 1, isBurnt: false },
      });
    }
    solids.push(...heap.solids);
    return heap;
  });
  return {
    data,
    layout,
    places,
    state: layout.start,
    pulls: [],
    solids,
    rooms,
    ground: [0, 1, 2].map((col) => ({ room: null, col, solids: [], water: 0 })),
    pools: rooms.map(({ water }) => ({
      h: levelOf(water),
      oh: levelOf(water),
    })),
    drops: [],
    puffs: [],
    queue: [],
    now: null,
    rate: 1,
    left: 0,
    isEnded: false,
    hint: null,
    hinted: new Set(),
    film: film && { pulls: film, stood: 0 },
    press: { x: 0, y: 0, left: 0 },
  };
}

/** A board after some pulls, all at rest. */
export function boardAfter(data: PinData, pulls: readonly number[]): Board {
  const b = newBoard(data);
  for (const pin of pulls) pullPin(b, pin);
  while (isAwake(b)) advance(b, true);
  return b;
}

// ---- What the player does. ----

/** Something falls, or the end is still to be shown. */
const isBusy = (b: Board) => !!b.now || b.queue.length > 0 || b.left > 0;

/** Lost, and that has been seen: only Play again or Undo go on. */
export const isOver = (b: Board) => b.isEnded && b.state.out !== "solved";

/** The player can pull, or take a pull back. */
export const isOpen = (b: Board) => !b.film && b.state.out !== "solved";

/**
 * Pulls a pin, at any moment: what still falls hurries up. Its steps, or null
 * when that is not possible: nothing changes then.
 */
export function pullPin(b: Board, pin: number): readonly Step[] | null {
  const next = pull(b.layout, b.state, pin);
  if (!next) return null;
  if (isBusy(b) && next.steps.length > 0) b.rate = HURRY;
  b.state = next.state;
  b.pulls.push(pin);
  b.queue.push(...next.steps.map((s, i) => ({ ...s, isFirst: i === 0 })));
  b.hint = null;
  if (b.state.out !== "play") b.left = b.state.out === "solved" ? WON : LOST;
  return next.steps;
}

/** One pull back, all at rest. False: at the start, or won. */
export function undo(b: Board): boolean {
  if (!isOpen(b) || b.pulls.length === 0) return false;
  const { hinted } = b;
  Object.assign(b, boardAfter(b.data, b.pulls.slice(0, -1)), { hinted });
  return true;
}

/** For the arrow keys: the next pin still in, round the end; null: none. */
export function choose(
  { state, layout }: Board,
  chosen: number | null,
  by: 1 | -1,
): number | null {
  if (state.out !== "play") return null;
  const all = layout.pins.length;
  let pin = chosen ?? (by > 0 ? -1 : 0);
  for (let n = 0; n < all; n++) {
    pin = (pin + by + all) % all;
    if (state.pins[pin]) return pin;
  }
  return null;
}

/** The first pull of the shortest way to win; null: there is none. */
const nextOf = (b: Board, all: Study) => all.get(keyOf(b.state))?.next ?? null;

/** The Hint button: marks a pin, or "back": nothing leads on from here. */
export function ask(b: Board, all: Study): "pull" | "back" {
  b.hint = nextOf(b, all);
  if (b.hint === null) return "back";
  b.hinted = new Set(b.hinted).add(keyOf(b.state));
  return "pull";
}

/** Whether the next hint would show nothing new. */
export const isHintFree = (b: Board, all: Study): boolean =>
  b.hinted.has(keyOf(b.state)) || nextOf(b, all) === null;

/** The pulls of a submission, or none. */
export const pullsOf = (submission: unknown): readonly number[] =>
  (submission as { pulls?: readonly number[] } | null)?.pulls ?? [];

// ---- One tick. ----

/** Even but without a pattern to see, 0 to 1; `by`: another row of them. */
const part = (n: number, by: number) => ((n + 1) * by) % 1;
/** The first two together spread evenly over a square. */
const [ROW1, ROW2, ROW3] = [0.7549, 0.5698, 0.618];

function puff(
  b: Board,
  look: Puff["look"],
  [x, y]: Place,
  many: number,
  up: number,
): void {
  for (let i = 0; i < many; i++)
    b.puffs.push({
      ...{ look, x, y, age: 0 },
      dx: (part(i, ROW1) - 0.5) * 46,
      dy: -up - 24 * part(i, ROW2),
      r: 4 + 5 * part(i, ROW3),
      life: ticks(650 + 250 * part(i, ROW1)),
    });
}

/** Whether what falls has the acorn take the gems that it meets. */
const takesGems = (b: Board, { to, col, moved, taken }: Step) =>
  to === null ? col === b.layout.basket && moved.includes("a") : taken > 0;

/** Who of a heap is still there after a step, in the order of their places. */
function leftOf(b: Board, all: readonly Solid[], step: Step): Solid[] {
  let out = step.putOut;
  return all.filter(
    ({ kind }) =>
      !(kind === "f" && out-- > 0) && !(kind === "g" && takesGems(b, step)),
  );
}

const wayOf = (
  body: Solid | Drop,
  points: readonly Place[],
  wait: number,
  isWater = false,
): Way => ({
  ...{ body, wait, isWater, leg: 0, at: 0, v: 30, isDone: false },
  legs: points.slice(1).flatMap((b, i): Leg[] => {
    const a = points[i];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return long > 0.01 ? [{ a, b, long, slope: (b[1] - a[1]) / long }] : [];
  }),
});

/** The next step: what lies in its room starts to fall. */
function begin(b: Board, still: boolean): Fall {
  const [step] = b.queue.splice(0, 1);
  // The last pull is seen at its own speed.
  if (step.isFirst && !b.queue.some((s) => s.isFirst)) b.rate = 1;
  const from = b.rooms[step.from];
  const goal = step.to === null ? b.ground[step.col] : b.rooms[step.to];
  const solids = from.solids.sort((s, t) => ORDER[s.kind] - ORDER[t.kind]);
  const { water } = from;
  from.solids = [];
  from.water = 0;
  b.drops = [];
  const ways: Way[] = [];
  if (still) return { step, goal, solids, water, ways, left: JUMP };

  const { rooms, tubes } = b.places;
  const tube = tubes[step.pin];
  const [endX, endY] = tube[tube.length - 1];
  const { x, y, low } = rooms[step.from];
  let wait = 0;
  for (let n = 0; n < water; n++) {
    for (let i = 0; i < DROPS; i++) {
      const aside = (part(i, ROW1) - 0.5) * 12;
      const start: Place = [x + low + (part(i, ROW2) - 0.5) * 14, y + 46];
      const to = step.to === null ? null : rooms[step.to];
      const end: Place = to
        ? [to.x + to.low + aside * 1.4, to.y + 50]
        : [endX + aside * 2, 464];
      const drop: Drop = {
        ...{ x: start[0], y: start[1], ox: start[0], oy: start[1] },
        ...{ r: 3.6 + 2.2 * part(i, ROW3), isSeen: false },
      };
      const points = [start, ...tube.map(([a, c]): Place => [a + aside, c])];
      b.drops.push(drop);
      ways.push(wayOf(drop, [...points, end], wait + i * 0.024, i === WET));
    }
    wait += 0.2;
  }
  const left = leftOf(b, [...goal.solids, ...solids], step);
  for (const s of solids) {
    // Its place there; what is gone at once falls to the lowest one.
    const n = Math.max(0, left.indexOf(s));
    const end = spotOf(b.places, step.to, step.col, n, s.kind);
    const points: Place[] = [
      [s.x, s.y],
      [tube[0][0], tube[0][1] - 2],
      ...tube.slice(1),
    ];
    if (step.to !== null)
      points.push([
        endX + (end[0] - endX) * 0.35,
        Math.max(endY + 8, end[1] - 16),
      ]);
    ways.push(wayOf(s, [...points, end], wait));
    wait += SIZE[s.kind] / 90;
  }
  return { step, goal, solids, water, ways, left: 0 };
}

const isSolid = (body: Solid | Drop): body is Solid => "kind" in body;

/** Along its way: faster down a slope, slower round a corner. */
function move(w: Way): void {
  if (w.wait > 0) {
    w.wait -= DT;
    return;
  }
  let leg = w.legs[w.leg];
  w.v = Math.min(FASTEST, Math.max(SLOWEST, w.v + G * leg.slope * DT));
  w.at += w.v * DT;
  while (w.at >= leg.long) {
    const next = w.legs[w.leg + 1];
    if (!next) {
      w.isDone = true;
      w.at = leg.long;
      break;
    }
    w.at -= leg.long;
    w.leg++;
    const across =
      ((leg.b[0] - leg.a[0]) * (next.b[0] - next.a[0])) /
      (leg.long * next.long);
    const turn = across + leg.slope * next.slope;
    w.v *= 0.55 + 0.45 * Math.max(0, turn);
    leg = next;
  }
  const k = w.at / leg.long;
  const x = leg.a[0] + (leg.b[0] - leg.a[0]) * k;
  const { body } = w;
  if (isSolid(body))
    body.a += ((x - body.x) / SIZE[body.kind]) * ROLL[body.kind];
  else body.isSeen = !w.isDone;
  body.x = x;
  body.y = leg.a[1] + (leg.b[1] - leg.a[1]) * k;
}

/** Something has come down into a heap: the picture of what the rules did. */
function meet(b: Board, { step, goal }: Fall, still: boolean): void {
  const { solids } = goal;
  const cloud: typeof puff = still ? () => {} : puff;
  const take = (s: Solid) => {
    solids.splice(solids.indexOf(s), 1);
    s.isGone = true;
  };
  for (const s of solids.filter((s) => s.kind === "f")) {
    if (goal.water === 0) break;
    goal.water--;
    take(s);
    cloud(b, "steam", [s.x, s.y], 9, 40);
  }
  const acorn = solids.find((s) => s.kind === "a");
  if (!acorn) return;
  if (step.burnt) {
    if (acorn.isBurnt || !solids.some((s) => s.kind === "f")) return;
    acorn.isBurnt = true;
    cloud(b, "smoke", [acorn.x, acorn.y], 8, 44);
  } else if (takesGems(b, step))
    for (const s of solids.filter((s) => s.kind === "g")) {
      take(s);
      cloud(b, "gem", [s.x, s.y], 5, 14);
    }
}

/** A thing has come down. */
function land(b: Board, fall: Fall, s: Solid, v: number, still: boolean) {
  const { goal } = fall;
  goal.solids.push(s);
  const [x, y] = b.places.basket;
  const isHome = goal.room === null && goal.col === b.layout.basket;
  if (!still) {
    if (isHome && s.kind === "f") puff(b, "smoke", [x, y - 12], 8, 44);
    if (!isHome || s.kind !== "g") {
      s.hop = HOP;
      s.high = Math.min(9, v / 60);
    }
  }
  meet(b, fall, still);
}

/** The fall goes on for a tick. True: all of it is down. */
function fallOn(b: Board, fall: Fall): boolean {
  const { step, goal, solids, water, ways } = fall;
  // On the ground the water is gone at once.
  const isKept = step.to !== null;
  if (fall.left > 0) {
    if (--fall.left > 0) return false;
    if (isKept) goal.water += water;
    for (const s of solids) land(b, fall, s, 0, true);
    meet(b, fall, true);
    return true;
  }
  for (const w of ways) {
    if (w.isDone) continue;
    move(w);
    if (!w.isDone) continue;
    if (isSolid(w.body)) land(b, fall, w.body, w.v, false);
    else if (w.isWater && isKept) {
      goal.water++;
      meet(b, fall, false);
    }
  }
  return ways.every((w) => w.isDone);
}

/** From one value towards another, a share of the way each tick. */
const near = (from: number, to: number, share: number, enough: number) =>
  Math.abs(to - from) <= enough ? to : from + (to - from) * share;

/** What lies there comes to its place, straight, and the water to its level. */
function rest(b: Board, still: boolean): void {
  const share = still ? 1 : DT * 10;
  for (const { room, col, solids } of [...b.rooms, ...b.ground])
    solids.forEach((s, n) => {
      const [x, y] = spotOf(b.places, room, col, n, s.kind);
      s.x = near(s.x, x, share, 0.05);
      s.y = near(s.y, y, share, 0.05);
      const turns = Math.round(s.a / 360) * 360;
      const a = near(s.a, turns, share, 0.5);
      // The same as straight, so the next fall counts from there.
      if (a === turns) s.oa -= turns;
      s.a = a === turns ? 0 : a;
    });
  b.pools.forEach((p, i) => {
    p.h = near(p.h, levelOf(b.rooms[i].water), still ? 1 : DT * 9, 0.2);
  });
}

/** One tick of the film: it presses a little before each of its pulls. */
function direct(b: Board, film: Film): void {
  if (b.press.left > 0) b.press.left--;
  if (isBusy(b)) {
    film.stood = 0;
    return;
  }
  film.stood++;
  const pin = film.pulls[b.pulls.length];
  if (pin === undefined) {
    if (film.stood > AGAIN) Object.assign(b, newBoard(b.data, film.pulls));
  } else if (film.stood === STAND - PRESS) {
    const [x, y] = gripOf(b.places, pin);
    b.press = { x, y, left: PRESS + PRESSED };
  } else if (film.stood >= STAND) pullPin(b, pin);
}

/**
 * One tick of the whole board. `still`: with less motion each step jumps to
 * its end. True: the end has just been shown, won or lost.
 */
export function advance(b: Board, still = false): boolean {
  if (b.film) direct(b, b.film);
  for (const body of [...b.solids, ...b.drops]) {
    body.ox = body.x;
    body.oy = body.y;
  }
  for (const s of b.solids) {
    s.oa = s.a;
    if (s.hop > 0) s.hop--;
    if (s.isGone) s.seen = still ? 0 : Math.max(0, s.seen - 1 / FADE);
  }
  for (const p of b.pools) p.oh = p.h;
  for (const p of b.puffs) p.age++;
  b.puffs = b.puffs.filter((p) => p.age < p.life);

  let hasEnded = false;
  for (let n = 0; n < b.rate; n++) {
    if (!b.now && b.queue.length > 0) b.now = begin(b, still);
    if (b.now) {
      if (fallOn(b, b.now)) b.now = null;
    } else if (b.left > 0 && --b.left === 0) {
      b.isEnded = true;
      hasEnded = true;
      const [x, y] = b.places.basket;
      if (b.state.out === "solved" && !still)
        puff(b, "win", [x, y - 22], 12, 60);
    }
    rest(b, still);
  }
  return hasEnded;
}

/** Whether anything moves: if not, the loop may sleep. */
export const isAwake = (b: Board): boolean =>
  b.film !== null ||
  isBusy(b) ||
  b.puffs.length > 0 ||
  b.pools.some((p) => p.h !== p.oh) ||
  b.solids.some(
    (s) =>
      s.hop > 0 ||
      (s.isGone && s.seen > 0) ||
      s.x !== s.ox ||
      s.y !== s.oy ||
      s.a !== s.oa,
  );

// ---- Between two ticks; `k`: the share of the way to the last one. ----

/** How far up a landed thing is in its bounce: a high arc and a low one. */
export function hopOf({ hop, high }: Solid, k: number): number {
  if (hop === 0) return 0;
  const at = Math.max(0, 1 - (hop + 1 - k) / HOP);
  const [u, h] = at < 0.62 ? [at / 0.62, high] : [(at - 0.62) / 0.38, high / 3];
  return 4 * h * u * (1 - u);
}

/** A cloud: it drifts off quickly, grows and is gone. */
export function puffAt(p: Puff, k: number) {
  const left = 1 - Math.max(0, p.age - 1 + k) / p.life;
  const far = 1 - left ** 4;
  return {
    x: p.x + p.dx * far,
    y: p.y + p.dy * far,
    r: p.r * (0.6 + 0.9 * far),
    opacity: 0.75 * (1 - far),
  };
}
