import {
  type AcornData,
  APART,
  actions,
  apply,
  BASKET_REACH,
  BUBBLE_REACH,
  check,
  common,
  copy,
  fanAt,
  GEM_REACH,
  GRAVITY,
  inLane,
  keyOf,
  MAX_MOVES,
  type Move,
  type Place,
  replay,
  type State,
  settle,
  start,
  step,
  WIDTH,
} from "./acorn-sim.ts";

// What leads to the basket: the rests an acorn can come to, the hint
// (`advice`) and the checks of a level (`direct`, `flaw`). Long work goes in
// steps, so that the board can spread a hint over frames. Without zod, and in
// all that `advice` runs only the Math functions the rules use: a hint is the
// same in every browser.

/** Work that can stop and go on. It yields the ticks simulated since the last stop. */
type Steps<T> = Generator<number, T, void>;

/** Runs such work to its end at once. */
export function finish<T>(steps: Generator<unknown, T, void>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** Most ticks between two stops: well under a millisecond. */
const SLICE = 500;
/** The acorn stays this far inside the board's sides and top. */
const FRAME = 14;

type Run = {
  /** It left the frame on the way. */
  outside: boolean;
  /** How far it was moved when it was put on its exact place of rest. */
  moved: number;
};

/** Lets the acorn move, to its end or for so many ticks at most. */
function* run(d: AcornData, s: State, ticks = Infinity): Steps<Run> {
  let outside = false;
  let { x, y } = s;
  for (let left = ticks; left > 0 && s.out === "move"; left -= SLICE) {
    const from = s.ticks;
    const to = from + Math.min(left, SLICE);
    while (s.out === "move" && s.ticks < to) {
      ({ x, y } = s);
      step(d, s);
      if (s.x < FRAME || s.x > WIDTH - FRAME || s.y < FRAME) outside = true;
    }
    yield s.ticks - from;
  }
  // Nearly asleep it moves less than 0.02 a tick: its place one tick ago is as
  // good as the one just before it was moved.
  const moved = Math.sqrt((s.x - x) * (s.x - x) + (s.y - y) * (s.y - y));
  return { outside, moved: s.out === "rest" ? moved : 0 };
}

/** The actions that do something at a rest: a fan only blows on what is in its lane. */
const restActions = (d: AcornData, s: State) =>
  actions(d, s).filter((a) => a[0] !== "f" || inLane(d, s, Number(a.slice(1))));

/** The state after an action, which has to be possible. */
function after(d: AcornData, s: State, action: string): State {
  const next = copy(s);
  apply(d, next, action);
  return next;
}

// ---- rests -----------------------------------------------------------------

/** With more rests than this a level is refused. */
const MAX_RESTS = 400;

export type Rest = {
  state: State;
  /** The fewest actions that lead here, each at a rest. */
  way: string[];
  /** Where each action leads, back to this rest too. */
  next: (Run & { action: string; end: State["out"] })[];
};
export type Rests = {
  /** By `keyOf`, the nearest first. */
  all: Map<string, Rest>;
  /** The fewest actions at rests that win; null when there are none. */
  win: string[] | null;
};

function* restsFrom(d: AcornData, from: State): Steps<Rests | null> {
  const all = new Map<string, Rest>([
    [keyOf(from), { state: from, way: [], next: [] }],
  ]);
  let win: string[] | null = null;
  // The loop goes on to the rests that it adds.
  for (const rest of all.values())
    for (const action of restActions(d, rest.state)) {
      const state = after(d, rest.state, action);
      const seen = yield* run(d, state);
      rest.next.push({ action, end: state.out, ...seen });
      const way = [...rest.way, action];
      if (state.out === "solved") win ??= way;
      if (state.out !== "rest" || all.has(keyOf(state))) continue;
      if (all.size >= MAX_RESTS) return null;
      all.set(keyOf(state), { state, way, next: [] });
    }
  return { all, win };
}

/**
 * Every rest that can be reached from a rest (the start) when each action
 * waits until the acorn hangs still; null when there are more than 400.
 */
export const rests = (d: AcornData, from = start(d)): Rests | null =>
  finish(restsFrom(d, from));

// ---- advice ----------------------------------------------------------------

/** A place on the acorn's way. */
export type Mark = {
  x: number;
  y: number;
  /**
   * How it moves there, in units a tick: the arrow. Two movements go the same
   * way when they are less than a right angle apart, so left differs from
   * right, and up from down.
   */
  dx: number;
  dy: number;
  /** `state.ticks` when it is there. */
  tick: number;
};
export type Advice =
  /** Nothing to do: it already falls into the basket. */
  | { kind: "wait" }
  /** Do this at the mark; without one, once the acorn hangs still. */
  | { kind: "act"; action: string; at: Mark | null }
  /** Nothing leads on from here, or it took too long to find. */
  | { kind: "back" };

/** Most ticks one hint simulates. */
const ADVICE_TICKS = 600_000;
/** How often the search for a moment looks, in ticks. */
const LOOK = 8;
/** Half a second to see the mark. */
const LEAD = 72;
/** A cut may come this many ticks before or after the mark. */
const SPARE = 12;
/** The acorn is at a mark when it is nearer than this. */
const AT_MARK = 8;

const markOf = (s: State): Mark => ({
  x: s.x,
  y: s.y,
  dx: s.x - s.px,
  dy: s.y - s.py,
  tick: s.ticks,
});

const near = (ax: number, ay: number, bx: number, by: number, reach: number) =>
  (ax - bx) * (ax - bx) + (ay - by) * (ay - by) < reach * reach;

/** Whether `a` passes the place of `b` the same way. */
const passes = (a: Mark, b: Mark) =>
  near(a.x, a.y, b.x, b.y, AT_MARK) && a.dx * b.dx + a.dy * b.dy > 0;

/**
 * The stored solution, played as it is: each rest on its way with its number
 * (the last one, should it come back), and the first move after which the
 * acorn leaves the frame, or -1.
 */
function* wayOf(
  d: AcornData,
): Steps<{ rank: Map<string, number>; outside: number }> {
  const s = start(d);
  const rank = new Map<string, number>();
  let outside = -1;
  for (const [i, [wait, action]] of d.solution.entries()) {
    const seen = yield* run(d, s, wait);
    if (seen.outside && outside < 0) outside = i - 1;
    if (s.out === "rest") rank.set(keyOf(s), i);
    apply(d, s, action);
  }
  const seen = yield* run(d, s);
  if (seen.outside && outside < 0) outside = d.solution.length - 1;
  return { rank, outside };
}

type Leads = (s: State) => boolean;

/**
 * The mark for an action that leads on from tick `from` to tick `to` of a
 * swing's `path`: nearest the middle, where the acorn has not passed the same
 * way before. Null when there is none, or a cut a little off does not do.
 */
function* markIn(
  d: AcornData,
  swing: State,
  path: Mark[],
  [from, to]: [from: number, to: number],
  action: string,
  leads: Leads,
): Steps<Mark | null> {
  const isNew = (at: number) => {
    const first = path.findIndex((p) => passes(p, path[at]));
    return (
      first >= from && path.slice(first, at).every((p) => passes(p, path[at]))
    );
  };
  const middle = Math.round((from + to) / 2);
  let at = -1;
  for (let off = 0; at < 0 && middle - off >= from + SPARE; off++) {
    at =
      [middle - off, middle + off].find((t) => t <= to - SPARE && isNew(t)) ??
      -1;
    yield 0;
  }
  if (at < 0) return null;
  for (const ticks of [at - SPARE, at + SPARE]) {
    const s = copy(swing);
    yield* run(d, s, ticks);
    if (!apply(d, s, action)) return null;
    yield* run(d, s);
    if (!leads(s)) return null;
  }
  return path[at];
}

/** The next moment in a swing for an action that leads on: the first to end. */
function* momentIn(
  d: AcornData,
  swing: State,
  leads: Leads,
): Steps<{ action: string; at: Mark } | null> {
  const s = copy(swing);
  const path = [markOf(s)];
  /** Actions that lead on now, and since which tick of the swing. */
  const open = new Map<string, number>();
  const go = (ticks: number) => {
    for (let n = 0; n < ticks && s.out === "move"; n++) {
      step(d, s);
      path.push(markOf(s));
    }
    return ticks;
  };
  yield go(LEAD);
  for (let t = LEAD; ; t += LOOK) {
    const now: string[] = [];
    for (const action of s.out === "move" ? actions(d, s) : []) {
      const then = after(d, s, action);
      yield* run(d, then);
      if (leads(then)) now.push(action);
    }
    for (const [action, from] of open) {
      if (now.includes(action)) continue;
      open.delete(action);
      const part: [number, number] = [from, t - LOOK];
      const at = yield* markIn(d, swing, path, part, action, leads);
      if (at) return { action, at };
    }
    if (s.out !== "move") return null;
    for (const action of now) if (!open.has(action)) open.set(action, t);
    yield go(LOOK);
  }
}

function* search(d: AcornData, state: State): Steps<Advice> {
  const { rank } = yield* wayOf(d);
  const calm = copy(state);
  yield* run(d, calm);
  if (calm.out === "solved") return { kind: "wait" };
  /** Its number on the stored way, or -1. */
  const place = (s: State) =>
    s.out === "rest" ? (rank.get(keyOf(s)) ?? -1) : -1;
  const here = place(calm);
  const leads: Leads = (s) => s.out === "solved" || place(s) > here;
  const still = (action: string): Advice => ({ kind: "act", action, at: null });
  const choices = calm.out === "rest" ? restActions(d, calm) : [];

  // Never into a timing that the puzzle does not need: rests come first.
  if (calm.out === "rest") {
    const found = yield* restsFrom(d, calm);
    if (found?.win) return still(found.win[0]);
  }
  for (const action of choices) {
    const then = after(d, calm, action);
    yield* run(d, then);
    if (leads(then)) return still(action);
  }
  if (state.out === "move") {
    const moment = yield* momentIn(d, state, leads);
    if (moment) return { kind: "act", ...moment };
  }
  for (const action of choices)
    if (yield* momentIn(d, after(d, calm, action), leads)) return still(action);
  return { kind: "back" };
}

/**
 * The next action from any state, in small steps: call `next()` until it is
 * done, or `finish` it. The state is not changed.
 */
export function* advice(
  d: AcornData,
  state: State,
): Generator<undefined, Advice, void> {
  const steps = search(d, copy(state));
  for (let ticks = 0; ticks < ADVICE_TICKS; ) {
    const { done, value } = steps.next();
    if (done) return value;
    ticks += value;
    yield;
  }
  return { kind: "back" };
}

// ---- checks of a level -----------------------------------------------------

/** An easy level takes this many actions at most. */
const EASY_ACTIONS = 4;
/** Of the moments to do the next right action too early, the share that may lose. */
const HASTY_LOSSES = 0.1;

/**
 * Whether haste is forgiven to who follows a way of actions at rests: the next
 * one done at every 8th tick of the swing before it.
 */
function forgiving(d: AcornData, way: string[]): boolean {
  let moments = 0;
  let lost = 0;
  let s = start(d);
  for (const [i, action] of way.entries()) {
    const swing = after(d, s, action);
    s = copy(swing);
    settle(d, s);
    const next = way[i + 1];
    while (next && swing.out === "move") {
      for (let n = 0; n < LOOK; n++) step(d, swing);
      if (swing.out !== "move" || !actions(d, swing).includes(next)) continue;
      const end = after(d, swing, next);
      settle(d, end);
      moments++;
      if (end.out === "lost") lost++;
    }
  }
  return lost <= moments * HASTY_LOSSES;
}

/**
 * An easy level: a few actions at rests win, so it never needs timing, and
 * haste on that way rarely loses. A wrong cut may lose.
 */
export function direct(d: AcornData): boolean {
  const win = rests(d)?.win;
  return !!win && win.length <= EASY_ACTIONS && forgiving(d, win);
}

/** A timed move must still do when it comes this much earlier or later. */
const MARGIN = 32;
/** Later than this the player can't foresee the swing. */
const LATEST = 240;
/** Most that friction may leave the acorn off its place of rest. */
const MAX_MOVED = 6;

const at = (what: string, [x, y]: readonly number[]) =>
  `the ${what} at ${x},${y}`;

/** A pin stands at least this far from the line of another rope. */
const PIN_CLEAR = 12;

function crowded(d: AcornData): string | null {
  const s = start(d);
  const all = (what: string, places: readonly (readonly number[])[]) =>
    places.map((p) => ({ name: at(what, p), x: p[0], y: p[1] }));
  const things = [
    ...all("pin", d.ropes),
    { name: "the start", x: s.x, y: s.y },
    ...all("ring", d.rings),
    ...all("bubble", d.bubbles),
    ...all(
      "fan",
      d.fans.map(fanAt).map(({ x, y }): Place => [x, y]),
    ),
    ...all("gem", d.gems),
    ...all("basket", [d.basket]),
  ];
  for (const [i, a] of things.entries())
    for (const b of things.slice(i + 1))
      if (near(a.x, a.y, b.x, b.y, APART))
        return `${a.name} and ${b.name} are less than ${APART} apart`;
  // Two ropes that lie over each other can't be told apart, nor cut one by one.
  for (const [i, [px, py]] of d.ropes.entries())
    for (const [j, [x, y]] of d.ropes.entries()) {
      const [dx, dy] = [x - s.x, y - s.y];
      const [qx, qy] = [px - s.x, py - s.y];
      const long = Math.sqrt(dx * dx + dy * dy);
      const along = (qx * dx + qy * dy) / long;
      const off = Math.abs(qx * dy - qy * dx) / long;
      if (i !== j && along > 0 && along < long && off < PIN_CLEAR)
        return `the rope c${j} runs over the pin of c${i}`;
    }
  return null;
}

/** Something not yet taken that the acorn touches where it hangs still. */
function touching(d: AcornData, s: State): string | null {
  const reaches = ([x, y]: readonly number[], reach: number) =>
    near(x, y, s.x, s.y, reach);
  const gem = d.gems.find((g, i) => s.gems[i] && reaches(g, GEM_REACH));
  if (gem) return at("gem", gem);
  const ring = d.rings.find((r, i) => s.rings[i] && reaches(r, r[2]));
  if (ring) return at("ring", ring);
  const bubble = d.bubbles.find(
    (b, i) => s.bubbles[i] && !s.held && reaches(b, BUBBLE_REACH),
  );
  if (bubble) return at("bubble", bubble);
  return !s.gems.includes(true) && reaches(d.basket, BASKET_REACH)
    ? at("basket", d.basket)
    : null;
}

/** What is wrong with the rests of a level, or with the ways between them. */
function badRest(d: AcornData): string | null {
  const found = rests(d);
  if (!found) return "too many rests";
  const named = (way: string[]) =>
    way.length ? `the rest after ${way.join(" ")}` : "the rest at the start";
  for (const { state, way, next } of found.all.values()) {
    if (!common(state.ropes, state.held))
      return `${named(way)}: its ropes have no common point`;
    const thing = touching(d, state);
    if (thing)
      return `${named(way)}: the acorn touches ${thing}, not yet taken`;
    for (const { action, end, outside, moved } of next) {
      if (end !== "rest") continue;
      if (outside)
        return `${action} at ${named(way)}: the acorn leaves the frame`;
      if (moved > MAX_MOVED)
        return `${named([...way, action])}: the acorn is moved by more than ${MAX_MOVED} onto its place`;
    }
  }
  return null;
}

/** Whether a player who does what `advice` says wins from the start. */
function hintsWin(d: AcornData): boolean {
  const s = start(d);
  const moves: Move[] = [];
  while (moves.length < MAX_MOVES) {
    const hint = finish(advice(d, s));
    if (hint.kind !== "act") break;
    finish(run(d, s, hint.at ? hint.at.tick - s.ticks : Infinity));
    moves.push([s.wait, hint.action]);
    if (!apply(d, s, hint.action)) break;
  }
  return check(d, moves).ok;
}

/** What makes a level unfair or unclear, the first thing found; null when it is fine. */
export function flaw(d: AcornData): string | null {
  const close = crowded(d);
  if (close) return close;

  const { solution } = d;
  const name = (i: number) => `move ${i + 1} (${solution[i][1]})`;
  const { outcome, state, still } = replay(d, solution);
  if (outcome !== "solved") return "the solution does not win";
  const { outside } = finish(wayOf(d));
  if (outside >= 0) return `${name(outside)}: the acorn leaves the frame`;

  const idle = d.rings.filter((_, i) => state.rings[i]);
  if (idle.length > 1)
    return `the solution does not use ${at("ring", idle[0])} and ${at("ring", idle[1])}`;
  const bubble = d.bubbles.find((_, i) => state.bubbles[i]);
  if (bubble) return `the solution does not use ${at("bubble", bubble)}`;
  const fan = d.fans.findIndex(
    (_, i) => !solution.some(([, action]) => action === `f${i}`),
  );
  if (fan >= 0) return `the solution does not use the fan f${fan}`;

  const timed = [...solution.keys()].filter((i) => !still[i]);
  for (const i of timed) {
    const [wait] = solution[i];
    if (wait < MARGIN || wait > LATEST)
      return `${name(i)} comes ${wait} ticks after the one before, not ${MARGIN} to ${LATEST}`;
  }
  // From here on a move at rest waits for the rest, whatever its stored wait.
  const wins = (
    moves: Move[],
    options: { gravity?: number; still: boolean[] },
  ) => replay(d, moves, options).state.out === "solved";
  for (const i of timed)
    for (const by of [-MARGIN, MARGIN]) {
      const moves = solution.map(
        ([wait, action], k): Move => [k === i ? wait + by : wait, action],
      );
      if (!wins(moves, { still }))
        return `${name(i)} fails ${MARGIN} ticks ${by < 0 ? "earlier" : "later"}`;
    }
  for (const [share, word] of [
    [0.98, "less"],
    [1.02, "more"],
  ] as const)
    if (!wins(solution, { gravity: GRAVITY * share, still }))
      return `the solution fails with 2 % ${word} gravity`;
  for (const i of timed)
    if (wins(solution, { still: still.map((rest, k) => rest || k === i) }))
      return `${name(i)} need not be timed: it may wait for the rest`;

  const rest = badRest(d);
  if (rest) return rest;
  for (const i of timed) {
    const last = still.lastIndexOf(true, i);
    const before = replay(d, solution.slice(0, last), { still }).state;
    const found = rests(d, before);
    if (!found) return "too many rests";
    if (found.win)
      return `${name(i)} need not be timed: from the rest before it ${found.win.join(" ")} wins, each at a rest`;
  }
  return hintsWin(d)
    ? null
    : "the hints from the start do not lead to the basket";
}
