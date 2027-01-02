// Makes boards of Acorn Drop from a run: ropes are drawn at random, actions are
// chosen one by one, each toy is put in the way of the acorn as it swings, and
// the gem and the basket go on the path it took. Then everything else is tried,
// so that no shorter or calmer way wins. How hard a board is comes from the
// number of actions and from how narrow the moments are that must not be missed.
// Ways with two timed actions in one swing are not looked at.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  type AcornData,
  APART,
  actions,
  apply,
  BUBBLE_REACH,
  copy,
  fanAt,
  GEM_REACH,
  HEIGHT,
  inLane,
  keyOf,
  levelProblem,
  type Move,
  type Place,
  replay,
  type State,
  settle,
  start,
  step,
  WIDTH,
} from "../../src/core/types/acorn-sim.ts";
import {
  direct,
  flaw,
  type Rests,
  rests,
} from "../../src/core/types/acorn-solve.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Range } from "./room-kit.ts";

/** How many of each a board has. */
type Kit = { ropes: number; rings: number; bubbles: number; fans: number };

type Shape = {
  kits: readonly Kit[];
  actions: Range;
  /** Actions that have to come while the acorn moves. */
  timed: Range;
  /** The fewest ticks in which each of them may come. */
  window: number;
};

const kit = (ropes: number, rings: number, bubbles = 0, fans = 0): Kit => ({
  ropes,
  rings,
  bubbles,
  fans,
});

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    kits: [kit(3, 0), kit(4, 0), kit(2, 1), kit(3, 1), kit(2, 2)],
    actions: [3, 4],
    timed: [0, 0],
    window: 0,
  },
  medium: {
    kits: [
      kit(2, 0, 1),
      kit(3, 0, 1),
      kit(3, 0, 1),
      kit(2, 1, 1),
      kit(2, 1, 1),
      kit(2, 1, 1),
      kit(2, 0, 1, 1),
      kit(2, 0, 1, 1),
    ],
    actions: [3, 4],
    timed: [1, 1],
    window: 200,
  },
  hard: {
    kits: [
      kit(3, 1, 1),
      kit(2, 2, 1),
      kit(3, 2, 1),
      kit(2, 1, 2),
      kit(3, 1, 2),
      kit(3, 0, 1, 1),
      kit(2, 1, 1, 1),
      kit(3, 1, 1, 1),
    ],
    actions: [5, 7],
    timed: [1, 2],
    window: 150,
  },
};

const PER_ACTION = 300;
const PER_TIMED = 1_500;
/** Shared by the ticks of its window, for each timed action. */
const PER_WINDOW = 20_000;

/** The basket stands this high, as on the hand-made boards. */
const BASKET_Y = 440;
/** The acorn stays this far inside the board, as `flaw` asks. */
const FRAME = 14;
/** And is moved no more than this onto its place of rest. */
const MAX_MOVED = 6;
/** A timed action may not have to come later than this, or earlier than that. */
const LATEST = 240;
const EARLIEST = 32;
/** A toy is met in the first so many ticks of a swing. */
const MEET_UNTIL = 200;
/** How often a swing is looked at for a moment to act, in ticks. */
const LOOK = 12;
/** A way through a moment of fewer ticks than this is left to luck. */
const LUCKY = 12;
/** So near to the start of its window lies what a player can see. */
const SIGNAL = 12;
/** An action moves the acorn at least so far. */
const LEAST_MOVE = 20;
/** A miss by less than this does not look like one. */
const CLOSE = 10;
/** Steps tried for one walk, those taken back too. */
const STEPS = 40;
/** Places tried for one toy. */
const SPOTS = 5;
/** The ropes alone take up at least so much of the board's width. */
const LEAST_WIDTH = 120;
/** The share kept of walks on which no place for the gem can be missed. */
const PLAIN = 0.3;
/** Two boards look alike when their things are on average nearer than this. */
const ALIKE = 55;
/** Ropes drawn, and walks on them, in one try. */
const DRAWS = 60;
const WALKS = 4;
/** Places tried for the gem of one walk. */
const GEMS_TRIED = 3;

/** Where the basket is while nobody has chosen its place. */
const NOWHERE: Place = [-9_999, -9_999];

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** A multiple of ten. */
const tens = (next: () => number, [least, most]: Range): number =>
  10 * between(next, [least / 10, most / 10]);

const isApart = (a: readonly number[], b: readonly number[]): boolean =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 >= APART ** 2;

/** All that has to stand apart. */
const placesOf = (d: AcornData): (readonly number[])[] => {
  const { x, y } = start(d);
  const fans = d.fans.map(fanAt).map((fan) => [fan.x, fan.y]);
  return [[x, y], ...d.ropes, ...d.rings, ...d.bubbles, ...fans, ...d.gems];
};

const areApart = (places: readonly (readonly number[])[]): boolean =>
  places.every((a, i) => places.slice(0, i).every((b) => isApart(a, b)));

/** Ropes that all reach one place; no toys, no gem, no basket yet. */
function drawn(next: () => number, { ropes }: Kit): AcornData {
  const [x, y] = [tens(next, [60, 300]), tens(next, [130, 260])];
  return {
    ropes: Array.from({ length: ropes }, () => {
      const pin = [tens(next, [30, 330]), tens(next, [20, 200])];
      const [dx, dy] = [pin[0] - x, pin[1] - y];
      // As the rules do: `Math.hypot` is not the same in every engine.
      const length = Math.sqrt(dx * dx + dy * dy);
      // Two of them hold the acorn, the others may hang loose.
      const loose = next() < 0.4 ? between(next, [5, 60]) : 0;
      return [pin[0], pin[1], Math.ceil(length) + loose];
    }),
    rings: [],
    bubbles: [],
    fans: [],
    gems: [],
    basket: NOWHERE,
    solution: [],
  };
}

type Toy = "rings" | "bubbles";
/** In the order they are put down; two rings may catch the acorn at once. */
const TOYS: readonly Toy[] = ["bubbles", "rings", "rings"];

/** Lets the acorn move from this state on, which stays as it is. */
function swingOf(d: AcornData, from: State): Swing {
  const s = copy(from);
  const path: Place[] = [];
  let caught: number | null = null;
  while (s.out === "move") {
    step(d, s);
    path.push([s.x, s.y]);
    if (caught === null && s.held && !from.held) caught = s.wait;
  }
  return { path, caught, end: s };
}

/**
 * The board with a ring or a bubble that the acorn meets in this swing, and not
 * before; null when that place will not do.
 */
function withToy(
  next: () => number,
  d: AcornData,
  swing: Place[],
  before: readonly Place[],
  toy: Toy,
): AcornData | null {
  const [x, y] = pick(next, swing.slice(0, MEET_UNTIL));
  const isRing = toy === "rings";
  const wanted = isRing ? tens(next, [50, 100]) : BUBBLE_REACH;
  const far = isRing ? wanted : 0;
  const at = [
    10 * Math.round((x + far * (2 * next() - 1)) / 10),
    10 * Math.round((y + far * (2 * next() - 1)) / 10),
  ];
  // A ring is whole on the board, and above the basket.
  const room = Math.min(at[0], WIDTH - at[0], at[1], BASKET_Y - at[1]);
  const radius = Math.min(wanted, room);
  const isMet = ([a, b]: Place) =>
    (a - at[0]) ** 2 + (b - at[1]) ** 2 < radius ** 2;
  if (
    room < (isRing ? 50 : APART) ||
    !swing.some(isMet) ||
    before.some(isMet) ||
    !placesOf(d).every((place) => isApart(place, at))
  )
    return null;
  return isRing
    ? { ...d, rings: [...d.rings, [at[0], at[1], radius]] }
    : { ...d, bubbles: [...d.bubbles, [at[0], at[1]]] };
}

/** The board with a fan that stands before the acorn where it hangs. */
function withFan(
  next: () => number,
  d: AcornData,
  { y }: State,
): AcornData | null {
  const fan: AcornData["fans"][number] = [
    10 * Math.round(y / 10) + 10 * between(next, [-2, 2]),
    next() < 0.5 ? "left" : "right",
  ];
  const at = fanAt(fan);
  return placesOf(d).every((place) => isApart(place, [at.x, at.y]))
    ? { ...d, fans: [...d.fans, fan] }
    : null;
}

/** Whether every rest is one, and no way between two leaves the frame. */
function isCalm(d: AcornData): boolean {
  const found = rests(d);
  return (
    !!found &&
    [...found.all.values()].every(({ next }) =>
      next.every(
        ({ end, outside, moved }) =>
          end !== "rest" || (!outside && moved <= MAX_MOVED),
      ),
    )
  );
}

/** The actions that do something now: a fan only in front of the acorn. */
const useful = (d: AcornData, s: State): string[] =>
  actions(d, s).filter(
    (action) => action[0] !== "f" || inLane(d, s, Number(action.slice(1))),
  );

function after(d: AcornData, s: State, action: string): State {
  const then = copy(s);
  apply(d, then, action);
  return then;
}

/** What an action comes to once the acorn hangs still, or how it ends. */
function endOf(d: AcornData, s: State, action: string) {
  const state = after(d, s, action);
  settle(d, state);
  return { state, end: state.out === "rest" ? keyOf(state) : state.out };
}

/** An action, and how long it waits; null: until the acorn hangs still. */
type Planned = readonly [wait: number | null, action: string];

/** One tick of a run: where the acorn is, and after how many actions. */
type Spot = { x: number; y: number; after: number; wait: number };

/** What the acorn does when the plan is carried out, tick by tick. */
function run(d: AcornData, plan: readonly Planned[]) {
  const s = start(d);
  const path: Spot[] = [];
  const moves: Move[] = [];
  const go = (ticks: number) => {
    for (let n = 0; n < ticks && s.out === "move"; n++) {
      step(d, s);
      path.push({ x: s.x, y: s.y, after: moves.length, wait: s.wait });
    }
  };
  for (const [wait, action] of plan) {
    go(wait ?? Infinity);
    moves.push([s.wait, action]);
    if (!apply(d, s, action)) return null;
  }
  go(Infinity);
  return { state: s, path, moves };
}

/** What the acorn does after an action when nothing else is done. */
type Swing = {
  path: Place[];
  /** The tick at which a bubble takes the acorn, or null. */
  caught: number | null;
  end: State;
  /** What `momentsIn` finds, once it was asked. */
  moments?: string[];
};

type Walk = {
  board: AcornData;
  plan: Planned[];
  /** Timed actions still to come. */
  timed: number;
  /** Where the plan leads, and all places on the way there. */
  state: State;
  path: readonly Place[];
  /** The swings from there by action: most are tried again and again. */
  swings: Map<string, Swing>;
};

/** The state on a board with one more toy that has not been met so far. */
const knowing = (s: State, toy: Toy): State =>
  toy === "rings"
    ? { ...s, rings: [...s.rings, true], ropes: [...s.ropes, null] }
    : { ...s, bubbles: [...s.bubbles, true] };

/** The walk with one more action, a toy it meets, and a timed one after it. */
function longer(
  next: () => number,
  walk: Walk,
  kit: Kit,
  { window }: Shape,
): Walk | null {
  let { board: d, timed, state } = walk;
  const plan = [...walk.plan];
  if (d.fans.length < kit.fans && next() < 0.5) {
    const more = withFan(next, d, state);
    if (more && inLane(more, state, d.fans.length)) d = more;
  }
  const choices = useful(d, state);
  if (choices.length === 0) return null;
  const action = pick(next, choices);
  const put = (toy: Toy, swing: Place[], earlier: readonly Place[]) => {
    for (let n = 0; n < SPOTS; n++) {
      const more = withToy(next, d, swing, earlier, toy);
      if (!more) continue;
      d = more;
      state = knowing(state, toy);
      return true;
    }
    return false;
  };
  const isLastRope = state.ropes.filter((rope) => rope).length === 1;
  const isMissing = (toy: Toy) =>
    d[toy].length < kit[toy] && (isLastRope || next() < 0.7);
  let known = d === walk.board ? walk.swings.get(action) : undefined;
  const swung = (): Swing => {
    if (known) return known;
    known = swingOf(d, after(d, state, action));
    if (d === walk.board) walk.swings.set(action, known);
    return known;
  };
  for (const toy of TOYS)
    if (isMissing(toy) && put(toy, swung().path, walk.path)) known = undefined;
  for (const toy of TOYS) {
    // In the way of an action that comes while a bubble lifts the acorn.
    if (timed === 0 || !isMissing(toy)) continue;
    const { caught, path } = swung();
    if (caught === null) continue;
    const earlier = [...walk.path, ...path];
    const wait = caught + between(next, [window / 2, window]);
    const swing = after(d, state, action);
    while (swing.out === "move" && swing.wait < wait) step(d, swing);
    const then = useful(d, swing);
    if (then.length === 0) continue;
    const later = swingOf(d, after(d, swing, pick(next, then)));
    if (put(toy, later.path, earlier)) known = undefined;
  }
  plan.push([null, action]);
  const { x, y } = state;
  const swing = swung();
  let { path, end } = swing;
  if (timed > 0 && swing.caught !== null) {
    const s = after(d, state, action);
    swing.moments ??= momentsIn(d, copy(s), swing, window);
    if (swing.moments.length > 0) {
      const wait = swing.caught + window / 2;
      const then = pick(next, swing.moments);
      timed--;
      plan.push([wait, then]);
      while (s.out === "move" && s.wait < wait) step(d, s);
      const later = swingOf(d, after(d, s, then));
      path = [...path.slice(0, s.wait), ...later.path];
      end = later.end;
    }
  }
  // The cut of a loose rope does nothing.
  const isMoved = path.some(
    ([a, b]) => (a - x) ** 2 + (b - y) ** 2 >= LEAST_MOVE ** 2,
  );
  return isMoved
    ? {
        board: d,
        plan,
        timed,
        // May be the state that `walk.swings` keeps: copy it before a change.
        state: end,
        path: [...walk.path, ...path],
        swings: new Map(),
      }
    : null;
}

/**
 * Actions at random until the acorn falls out, with the toys of the kit put in
 * its way as it goes. One that loses it too early is taken back.
 */
function wander(
  next: () => number,
  bare: AcornData,
  kit: Kit,
  shape: Shape,
): Walk | null {
  const [least, most] = shape.timed;
  const state = start(bare);
  const walks: Walk[] = [
    {
      board: bare,
      plan: [],
      timed: between(next, [least, Math.min(most, kit.bubbles)]),
      state,
      path: [[state.x, state.y]],
      swings: new Map(),
    },
  ];
  for (let n = 0; n < STEPS; n++) {
    const more = longer(next, walks[walks.length - 1], kit, shape);
    // Only a bubble makes an action timed.
    const canGoOn =
      more?.state.out === "rest" &&
      more.plan.length < shape.actions[1] &&
      more.timed <=
        kit.bubbles - more.state.bubbles.filter((isThere) => !isThere).length;
    if (canGoOn) walks.push(more);
    else if (more?.state.out === "lost" && isWhole(more, kit, shape))
      return more;
    else if (walks.length > 1 && next() < 0.2) walks.pop();
  }
  return null;
}

/** Whether a walk took all there is on the board, and is as long as asked. */
const isWhole = (
  { board: d, plan, timed, state }: Walk,
  kit: Kit,
  { actions: [least, most] }: Shape,
): boolean =>
  timed === 0 &&
  plan.length >= least &&
  plan.length <= most &&
  d.rings.length === kit.rings &&
  d.bubbles.length === kit.bubbles &&
  d.fans.length === kit.fans &&
  ![...state.rings, ...state.bubbles].includes(true) &&
  state.ropes.every((rope) => rope === null) &&
  d.fans.every((_, i) => plan.some(([, action]) => action === `f${i}`));

/**
 * The actions that do the same all through a moment as a bubble lifts the
 * acorn, and something else once it hangs still: that would not be timed. `s`
 * is the first state of the swing.
 */
function momentsIn(
  d: AcornData,
  s: State,
  { caught, end: last }: Swing,
  window: number,
): string[] {
  if (caught === null || caught + window / 2 > LATEST) return [];
  const go = (wait: number) => {
    while (s.out === "move" && s.wait < wait) step(d, s);
  };
  const endIn = (state: State, action: string) =>
    useful(d, state).includes(action) ? endOf(d, state, action).end : null;
  go(caught + LOOK);
  const first = useful(d, s)
    .map((action) => ({ action, end: endIn(s, action) }))
    .filter(({ end }) => end !== "lost");
  if (first.length === 0) return [];
  go(caught + window);
  if (s.out !== "move" && s.out !== "rest") return [];
  return first
    .filter(({ action, end }) => endIn(s, action) === end)
    .filter(({ action, end }) => endIn(last, action) !== end)
    .map(({ action }) => action);
}

/**
 * The ticks around the stored wait of a timed action in which it does. Only a
 * stride of 1 looks at every tick between.
 */
function windowOf(
  d: AcornData,
  still: readonly boolean[],
  i: number,
  stride: number,
): { from: number; to: number } {
  const [stored, action] = d.solution[i];
  const swing = start(d);
  for (const [k, [wait, before]] of d.solution.slice(0, i).entries()) {
    while (swing.out === "move" && (still[k] || swing.wait < wait))
      step(d, swing);
    apply(d, swing, before);
  }
  const states = [swing];
  const endAt = (wait: number): string | null => {
    while (states.length <= wait) {
      const s = copy(states[states.length - 1]);
      step(d, s);
      states.push(s);
    }
    const s = states[wait];
    return s?.out === "move" ? endOf(d, s, action).end : null;
  };
  // At the same rest all goes on as it did; only another one is played out.
  const end = (still[i + 1] ?? true) ? endAt(stored) : null;
  const wins = (wait: number) => {
    const now = endAt(wait);
    if (now === null || now === end) return now !== null;
    const moves = d.solution.map(([w, a], k): Move => [k === i ? wait : w, a]);
    return replay(d, moves, { still }).outcome === "solved";
  };
  const edge = (side: 1 | -1) => {
    let wait = stored;
    while (wins(wait + side * stride)) wait += side * stride;
    while (stride > 1 && wins(wait + side)) wait += side;
    return wait;
  };
  return { from: edge(-1), to: edge(1) };
}

type Timing = { i: number; from: number; to: number };

/** The timed actions of the stored solution; null when it does not win. */
function timingsOf(d: AcornData, stride = 1): Timing[] | null {
  const { outcome, still } = replay(d, d.solution);
  if (outcome !== "solved") return null;
  return still.flatMap((rest, i) =>
    rest ? [] : [{ i, ...windowOf(d, still, i, stride) }],
  );
}

/** The effort by the stored solution, measured on the lesser mirror image. */
function effortOf(data: AcornData): number {
  const [d] = [data, mirrored(data)].sort((a, b) =>
    canonical(a) < canonical(b) ? -1 : 1,
  );
  const timings = timingsOf(d) ?? [];
  return Math.round(
    PER_ACTION * d.solution.length +
      timings.reduce(
        (sum, { from, to }) => sum + PER_TIMED + PER_WINDOW / (to - from + 1),
        0,
      ),
  );
}

/** Left and right changed. */
const mirrored = (d: AcornData): AcornData => {
  const flip = <T extends number[]>([x, ...rest]: T) =>
    [WIDTH - x, ...rest] as T;
  return {
    ...d,
    ropes: d.ropes.map(flip),
    rings: d.rings.map(flip),
    bubbles: d.bubbles.map(flip),
    fans: d.fans.map(([y, side]) => [y, side === "left" ? "right" : "left"]),
    gems: d.gems.map(flip),
    basket: flip(d.basket),
  };
};

/** The lesser text of the board and its mirror image, without the solution. */
const same = (data: unknown): string =>
  [data as AcornData, mirrored(data as AcornData)]
    .map(({ solution: _, basket, ...lists }) =>
      canonical([
        basket,
        ...Object.entries(lists).map(([name, list]) => [
          name,
          list.map(canonical).sort(),
        ]),
      ]),
    )
    .sort()[0];

/** Where all things are, one kind after the other, each from left to right. */
const layoutOf = (d: AcornData): number[] => {
  const { x, y } = start(d);
  const fans = d.fans.map(fanAt).map((fan): Place => [fan.x, fan.y]);
  return [[[x, y]], d.ropes, d.rings, d.bubbles, fans, d.gems, [d.basket]]
    .map((places) => places.map(([x, y]): Place => [x, y]))
    .flatMap((places) => places.sort((a, b) => a[0] - b[0] || a[1] - b[1]))
    .flat();
};

/** Whether things stand so near to those of another board that it looks alike. */
const looksLike = (a: readonly number[], b: readonly number[]): boolean =>
  a.reduce((sum, n, i) => sum + (n - b[i]) ** 2, 0) / (a.length / 2) <
  ALIKE ** 2;

/**
 * Whether the acorn can be brought into the basket from a rest when no more
 * than `left` is spent on actions, each at a rest or in a moment that is not
 * left to luck. `after` asks the same when the next action is given.
 */
function searchOf(d: AcornData) {
  /** By rest: with how much it is known to win, and with how much not. */
  const enough = new Map<string, number>();
  const tooLittle = new Map<string, number>();

  const wins = (s: State, left: number): boolean => {
    if (s.out !== "rest") return s.out === "solved";
    const key = keyOf(s);
    if (left >= (enough.get(key) ?? Infinity)) return true;
    if (left <= (tooLittle.get(key) ?? 0)) return false;
    const choices = useful(d, s);
    const found =
      choices.some((action) => winsAtRest(s, action, left)) ||
      choices.some((action) => winsInSwing(s, action, left));
    (found ? enough : tooLittle).set(key, left);
    return found;
  };

  const winsAtRest = (s: State, action: string, left: number): boolean =>
    left >= PER_ACTION && wins(endOf(d, s, action).state, left - PER_ACTION);

  const winsInSwing = (s: State, action: string, left: number): boolean => {
    const rest = left - 2 * PER_ACTION - PER_TIMED;
    if (rest < 0) return false;
    const states = [after(d, s, action)];
    for (let last = states[0]; last.out === "move"; states.push(last)) {
      last = copy(last);
      step(d, last);
    }
    const winsAt = (wait: number, then: string): boolean => {
      const state = states[wait];
      return (
        state?.out === "move" &&
        useful(d, state).includes(then) &&
        wins(endOf(d, state, then).state, rest)
      );
    };
    // Each moment that is long enough has one of these ticks in it.
    for (let wait = 0; wait < states.length; wait += LUCKY)
      for (const then of useful(d, states[wait])) {
        if (!winsAt(wait, then)) continue;
        let [from, to] = [wait, wait];
        while (to - from + 1 < LUCKY && winsAt(from - 1, then)) from--;
        while (to - from + 1 < LUCKY && winsAt(to + 1, then)) to++;
        if (to - from + 1 >= LUCKY) return true;
      }
    return false;
  };

  return {
    wins,
    after: (s: State, action: string, left: number): boolean =>
      winsAtRest(s, action, left) || winsInSwing(s, action, left),
  };
}

/** What the stored way costs from each of its actions on. */
const costsOf = (solution: readonly Move[], still: readonly boolean[]) =>
  solution.map((_, i) =>
    still
      .slice(i)
      .reduce((sum, rest) => sum + PER_ACTION + (rest ? 0 : PER_TIMED), 0),
  );

/** The board without a rope or a ring, by its slot, and its way without it. */
function without(d: AcornData, still: readonly boolean[], slot: number) {
  const board: AcornData = {
    ...d,
    ropes: d.ropes.filter((_, i) => i !== slot),
    rings: d.rings.filter((_, i) => d.ropes.length + i !== slot),
  };
  const plan = d.solution.flatMap(([wait, action], i): Planned[] => {
    const at = action[0] === "c" ? Number(action.slice(1)) : -1;
    if (at === slot) return [];
    return [[still[i] ? null : wait, at > slot ? `c${at - 1}` : action]];
  });
  return { board, plan };
}

/**
 * Whether each rope and each ring matters: the stored way does not win without
 * it, or cutting it too early at a rest on that way loses.
 */
function isAllNeeded(
  d: AcornData,
  search: ReturnType<typeof searchOf>,
): boolean {
  const { still } = replay(d, d.solution);
  const costs = costsOf(d.solution, still);
  const s = start(d);
  const stops = d.solution.flatMap(([wait, action], i) => {
    while (s.out === "move" && (still[i] || s.wait < wait)) step(d, s);
    const stop = { state: copy(s), action, left: costs[i] + PER_ACTION };
    apply(d, s, action);
    return still[i] ? [stop] : [];
  });
  return [...d.ropes, ...d.rings].every((_, slot) => {
    const { board, plan } = without(d, still, slot);
    return (
      run(board, plan)?.state.out !== "solved" ||
      stops.some(
        ({ state, action, left }) =>
          action !== `c${slot}` &&
          state.ropes[slot] !== null &&
          !search.after(state, `c${slot}`, left),
      )
    );
  });
}

/**
 * Of some places for a gem those that can be missed: a way by rests leads into
 * the basket and not through the gem.
 */
function missable(bare: AcornData, gems: readonly Place[]): Place[] {
  const first = start(bare);
  const stops = new Map([[keyOf(first), first]]);
  const ways = new Map<string, { path: Place[]; end: string }[]>();
  // The loop goes on to the rests that it adds. It has no limit of its own: `make`
  // asks `isCalm` first, which refuses a board with too many rests.
  for (const [key, state] of stops) {
    const swings = useful(bare, state).map((action) => {
      const { path, end } = swingOf(bare, after(bare, state, action));
      if (end.out !== "rest") return { path, end: end.out };
      if (!stops.has(keyOf(end))) stops.set(keyOf(end), end);
      return { path, end: keyOf(end) };
    });
    ways.set(key, swings);
  }
  return gems.filter(([x, y]) => {
    const isTaken = ([a, b]: Place) =>
      (a - x) ** 2 + (b - y) ** 2 < GEM_REACH ** 2;
    const met = new Set([keyOf(first)]);
    for (const key of met)
      for (const { path, end } of ways.get(key) ?? [])
        if (!met.has(end) && !path.some(isTaken)) met.add(end);
    return met.has("solved");
  });
}

/**
 * Whether the acorn can pass the gem or a ring so closely, on a way by rests,
 * that nobody can foresee that it misses.
 */
const isCloseMiss = (d: AcornData, { all }: Rests): boolean =>
  [...all.values()].some(({ state }) =>
    useful(d, state).some((action) => {
      const s = after(d, state, action);
      const things = [...d.gems.map(([x, y]) => [x, y, GEM_REACH]), ...d.rings];
      const least = things.map(() => Infinity);
      while (s.out === "move") {
        step(d, s);
        for (const [i, [x, y]] of things.entries())
          least[i] = Math.min(least[i], (s.x - x) ** 2 + (s.y - y) ** 2);
      }
      return [...s.gems, ...s.rings].some(
        (isThere, i) => isThere && least[i] < (things[i][2] + CLOSE) ** 2,
      );
    }),
  );

/** The plan with each timed action in the middle of its window; or why not. */
function centred(
  d: AcornData,
  plan: readonly Planned[],
  { window }: Shape,
): Planned[] | { no: string } {
  const ran = run(d, plan);
  if (ran?.state.out !== "solved") return { no: "the gem is missed" };
  const timings = timingsOf({ ...d, solution: ran.moves }, LOOK);
  if (timings?.length !== plan.filter(([wait]) => wait !== null).length)
    return { no: "the timing is not needed" };
  if (timings.some(({ from, to }) => to - from + 1 < window))
    return { no: "a moment too short" };
  return plan.map((planned, k): Planned => {
    const timing = timings.find(({ i }) => i === k);
    if (!timing) return planned;
    const middle = Math.round((timing.from + timing.to) / 2);
    return [Math.min(LATEST, middle), planned[1]];
  });
}

/** The board with its run stored, each timed action in the middle; or why not. */
function stored(
  d: AcornData,
  plan: readonly Planned[],
  shape: Shape,
): AcornData | { no: string } {
  const middles = centred(d, plan, shape);
  if ("no" in middles) return middles;
  const ran = run(d, middles);
  if (ran?.state.out !== "solved") return { no: "the gem is missed" };
  return { ...d, solution: ran.moves };
}

/** What is wrong with the moments of a stored way, or null. */
function badMoment(
  board: AcornData,
  timings: readonly Timing[],
  { window }: Shape,
): string | null {
  for (const { i, from, to } of timings) {
    if (to - from + 1 < window) return "a moment too short";
    if (board.solution[i][0] < EARLIEST) return "a moment too early";
    const s = start(board);
    for (const [wait, action] of board.solution.slice(0, i)) {
      while (s.out === "move" && s.wait < wait) step(board, s);
      apply(board, s, action);
    }
    let isSeen = false;
    while (s.out === "move" && s.wait < from + SIGNAL) {
      const before = [s.held, s.gems[0]];
      step(board, s);
      isSeen ||=
        s.wait >= from - SIGNAL &&
        (s.held !== before[0] || s.gems[0] !== before[1]);
    }
    if (!isSeen) return "nothing to see when a moment begins";
  }
  return null;
}

/** The board with the gem and the basket on the path of the plan. */
function planted(
  next: () => number,
  walk: Walk,
  aim: Ranked,
): ReturnType<Generator["make"]> {
  const shape = SHAPES[aim];
  const low = walk.path.filter(([, y]) => y < BASKET_Y).pop();
  if (!low || walk.state.y < BASKET_Y) return { no: "no fall into a basket" };
  const basket: Place = [10 * Math.round(low[0] / 10), BASKET_Y];
  const bare = { ...walk.board, basket };
  // Before the gem is put on the path, which changes with the timing.
  const plan = centred(bare, walk.plan, shape);
  if ("no" in plan) return plan;
  const ran = run(bare, plan);
  if (!ran) return { no: "no fall into a basket" };
  const hanging = ran.path.filter(({ after }) => after < plan.length).pop();
  if (hanging && hanging.y > BASKET_Y - APART)
    return { no: "it hangs in the basket" };
  const spots = ran.path.filter(
    ({ after, wait, y }) =>
      y < BASKET_Y - APART && after < plan.length && wait % LOOK === 0,
  );
  const gems = new Map(
    spots.map(({ x, y }): [string, Place] => {
      const gem: Place = [10 * Math.round(x / 10), 10 * Math.round(y / 10)];
      return [canonical(gem), gem];
    }),
  );
  let no = "no place for the gem";

  const places = [...placesOf(bare), basket];
  if (!areApart(places)) return { no: "no place for the basket" };
  const apart = shuffler(next)([...gems.values()]).filter((gem) =>
    places.every((place) => isApart(place, gem)),
  );
  const better = missable(bare, apart);
  if (apart.length > 0 && better.length === 0 && next() > PLAIN)
    return { no: "every way takes the gem" };
  for (const gem of [...better, ...apart].slice(0, GEMS_TRIED)) {
    const d: AcornData = { ...bare, gems: [gem] };
    const all = rests(d);
    if (!all) {
      no = "too many rests";
      continue;
    }
    const { win } = all;
    if (aim === "easy" ? win?.length !== plan.length : win) {
      no = aim === "easy" ? "a shorter way" : "no timing needed";
      continue;
    }
    const board = stored(d, plan, shape);
    if ("no" in board) {
      no = board.no;
      continue;
    }
    const timed = plan.filter(([wait]) => wait !== null).length;
    const cost = PER_ACTION * plan.length + PER_TIMED * timed;
    const search = searchOf(board);
    const from = start(board);
    if (aim === "easy") {
      if (isCloseMiss(board, all)) {
        no = "a miss by a hair";
        continue;
      }
      const forks = [...all.all.values()].filter(
        ({ state }) =>
          search.wins(state, cost) &&
          useful(board, state).some((a) => !search.after(state, a, cost)),
      );
      if (forks.length < 2) {
        no = "one choice only";
        continue;
      }
    }
    if (!isAllNeeded(board, search)) {
      no = "a rope or a ring for nothing";
      continue;
    }
    // Without a way by rests none is direct.
    if (aim === "easy" && !direct(board)) {
      // Another gem seldom changes that.
      no = "haste loses";
      break;
    }
    if (levelProblem(board) || flaw(board)) {
      no = "a flaw";
      continue;
    }
    if (search.wins(from, cost - PER_ACTION)) {
      no = "a cheaper way";
      continue;
    }
    // One more puff of a fan than on the stored way is looked at too.
    const firsts = useful(board, from);
    const losing = firsts.filter(
      (action) => !search.after(from, action, cost + PER_ACTION),
    );
    if (losing.length === 0) {
      no = "any first action will do";
      continue;
    }
    const timings = timingsOf(board) ?? [];
    const bad = badMoment(board, timings, shape);
    if (bad) {
      no = bad;
      continue;
    }
    return {
      data: board,
      effort: effortOf(board),
      facts: {
        actions: plan.length,
        "timed actions": timed,
        ...(timed > 0 && {
          "narrowest window": Math.min(
            ...timings.map(({ from, to }) => to - from + 1),
          ),
        }),
        ropes: board.ropes.length,
        rings: board.rings.length,
        bubbles: board.bubbles.length,
        fans: board.fans.length,
        "first actions": firsts.length,
        "first actions that lose": losing.length,
      },
    };
  }
  return { no };
}

/** How many of each a board has, as the key of the boards made with them. */
const kitOf = ({ ropes, rings, bubbles, fans }: AcornData): string =>
  [ropes, rings, bubbles, fans].map((list) => list.length).join();

export const maker = (): Generator => {
  const made = new Map<string, number[][]>();
  const remember = (d: AcornData) => {
    made.set(kitOf(d), [...(made.get(kitOf(d)) ?? []), layoutOf(d)]);
  };
  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const kit = pick(next, shape.kits);
      let no = "no ropes that hold";
      for (let n = 0; n < DRAWS; n++) {
        const bare = drawn(next, kit);
        const { x, y, out } = start(bare);
        const across = placesOf(bare).map(([x]) => x);
        if (
          out !== "rest" ||
          x < FRAME ||
          x > WIDTH - FRAME ||
          y > HEIGHT - APART ||
          Math.max(...across) - Math.min(...across) < LEAST_WIDTH ||
          !areApart(placesOf(bare)) ||
          !isCalm(bare)
        )
          continue;
        for (let m = 0; m < WALKS; m++) {
          const walk = wander(next, bare, kit, shape);
          if (!walk) {
            no = "no way on these ropes";
            continue;
          }
          if (!isCalm(walk.board)) {
            no = "a wild way between two rests";
            continue;
          }
          const board = planted(next, walk, aim);
          if ("no" in board) {
            no = board.no;
            continue;
          }
          const d = board.data as AcornData;
          const layouts = [d, mirrored(d)].map(layoutOf);
          const others = made.get(kitOf(d)) ?? [];
          if (others.some((b) => layouts.some((a) => looksLike(a, b)))) {
            no = "looks like another board";
            continue;
          }
          remember(d);
          return board;
        }
      }
      return { no };
    },
    same,
    effortOf: (data) => effortOf(data as AcornData),
    known: (data) => remember(data as AcornData),
  };
};
