import {
  check,
  type GearsData,
  isTouching,
  type Refusal,
  type Run,
  refusal,
  run,
  sizesLeft,
} from "../../../core/types/gears-sim.ts";
import { solution } from "../../../core/types/gears-solve.ts";

// The pure part of the "gears" board: which gear of the tray lies on which
// peg, the player's moves, and the hints. No DOM, no i18n, no angles (those
// are in places.ts). A gear is named by its index in the tray; gears of one
// size can stand in for each other.

/** The gear on each peg, null for none. */
type On = readonly (number | null)[];

/** Never changed: every move gives a new one, or the same if nothing moves. */
export type Board = {
  readonly data: GearsData;
  readonly on: On;
  /** What Undo goes back to, the latest last. */
  readonly past: readonly On[];
  /** The peg whose gear the keys have just changed: more of it is one step. */
  readonly cycled: number | null;
  /** The states, by `keyOf`, where a hint was shown: there it stays free. */
  readonly hinted: ReadonlySet<string>;
};

/** A gear on to a peg, or back to the tray (null). */
export type Step = { gear: number; peg: number | null };

export const newBoard = (data: GearsData): Board => ({
  data,
  on: data.pegs.map(() => null),
  past: [],
  cycled: null,
  hinted: new Set(),
});

const sizesIn = (d: GearsData, on: On): number[] =>
  on.map((gear) => (gear === null ? 0 : d.tray[gear]));

/** The radius on each peg, 0 for none: `on` of a submission. */
export const sizesOf = ({ data, on }: Board): number[] => sizesIn(data, on);

export const runOf = (b: Board): Run => run(b.data, sizesOf(b));
export const isWon = (b: Board): boolean => runOf(b).isWon;

/**
 * Which wheel each gear of `runOf` is: motor, bells and sleeping gears first,
 * then the tray. Unlike a run's index, a wheel's number stays the same.
 */
export const wheelsOf = ({ data, on }: Board): number[] => {
  const fixed = 1 + data.bells.length + data.still.length;
  const placed = on.filter((gear) => gear !== null);
  return [...Array(fixed).keys(), ...placed.map((gear) => fixed + gear)];
};

const keyOf = (b: Board): string => sizesOf(b).join("");

// ---- What the player does. ----

const lifted = (on: On, gear: number): On =>
  on.map((g) => (g === gear ? null : g));

/** One step, whether it is allowed or not. */
const moved = (b: Board, { gear, peg }: Step): Board => ({
  ...b,
  on: lifted(b.on, gear).map((g, i) => (i === peg ? gear : g)),
  past: [...b.past, b.on],
  cycled: null,
});

const refusalOf = ({ data, on }: Board, gear: number, peg: number) =>
  refusal(data, sizesIn(data, lifted(on, gear)), peg, data.tray[gear]);

/** Puts a gear on a peg, from the tray or another peg; or why it can't be. */
export function place(b: Board, gear: number, peg: number): Board | Refusal {
  if (b.on[peg] === gear) return b;
  return refusalOf(b, gear, peg) ?? moved(b, { gear, peg });
}

export const putBack = (b: Board, gear: number): Board =>
  b.on.includes(gear) ? moved(b, { gear, peg: null }) : b;

/** The other pegs where a gear fits. */
export const fitsOf = (b: Board, gear: number): number[] =>
  [...b.on.keys()].filter(
    (peg) => b.on[peg] !== gear && !refusalOf(b, gear, peg),
  );

export const undo = (b: Board): Board =>
  b.past.length === 0
    ? b
    : {
        ...b,
        on: b.past[b.past.length - 1],
        past: b.past.slice(0, -1),
        cycled: null,
      };

/** For the keys: the next larger gear that fits on this peg, then none. */
export function cycle(b: Board, peg: number): Board {
  const { data } = b;
  const bare = b.on.map((gear, i) => (i === peg ? null : gear));
  const sizes = sizesIn(data, bare);
  const now = sizesOf(b)[peg];
  const next =
    sizesLeft(data, sizes)
      .sort((r, s) => r - s)
      .find((r) => r > now && !refusal(data, sizes, peg, r)) ?? 0;
  if (next === now) return b;
  const past = b.cycled === peg ? b.past : [...b.past, b.on];
  const start = past[past.length - 1];
  // Once round is no step: Undo would change nothing.
  if (sizesIn(data, start)[peg] === next)
    return { ...b, on: start, past: past.slice(0, -1), cycled: null };
  const gear = data.tray.findIndex((r, i) => r === next && !bare.includes(i));
  const on = bare.map((g, i) => (i === peg && next ? gear : g));
  return { ...b, on, past, cycled: peg };
}

// ---- The way to win. ----

const known = new WeakMap<GearsData, readonly number[] | null>();
/** Looks at every placement: once a level, and only when a hint needs it. */
function rightOf(d: GearsData): readonly number[] | null {
  let right = known.get(d);
  if (right === undefined) {
    right = solution(d);
    known.set(d, right);
  }
  return right;
}

/** Which gear `goal` still needs next: one that is driven at once. */
function missing(b: Board, goal: readonly number[]): Step | null {
  const { data, on } = b;
  const { gears, ways } = runOf(b);
  const pegs = [...on.keys()].filter((i) => goal[i] && on[i] === null);
  const isDriven = (peg: number) =>
    gears.some(
      (g, i) => ways[i] !== 0 && isTouching(g, [...data.pegs[peg], goal[peg]]),
    );
  const peg = pegs.find(isDriven) ?? pegs[0];
  if (peg === undefined) return null;
  const gear = data.tray.findIndex(
    (r, i) => r === goal[peg] && !on.includes(i),
  );
  return { gear, peg };
}

/** Towards the win: a wrong gear back, else a right one on; null: all right. */
export function nextStep(b: Board): Step | null {
  const right = rightOf(b.data);
  if (!right) return null;
  const wrong = sizesOf(b).findIndex((r, peg) => r && r !== right[peg]);
  const gear = b.on[wrong] ?? null;
  return gear === null ? missing(b, right) : { gear, peg: null };
}

/** The Hint button: makes the next step and tells which; null: there is none. */
export function hint(b: Board): { board: Board; step: Step } | null {
  const step = nextStep(b);
  if (!step) return null;
  const hinted = new Set(b.hinted).add(keyOf(b));
  return { board: { ...moved(b, step), hinted }, step };
}

/** Whether the next hint shows nothing new. Does not work out the solution. */
export const isHintFree = (b: Board): boolean =>
  b.hinted.has(keyOf(b)) || isWon(b);

/**
 * The boards from the empty one to a submission's, gear by gear along the
 * drive: Show solution plays them, a review takes the last. Only the empty one
 * when the submission does not win.
 */
export function stagesOf(d: GearsData, submission: unknown): Board[] {
  const stages = [newBoard(d)];
  const on = (submission as { on?: unknown } | null)?.on;
  if (!Array.isArray(on) || !check(d, on).ok) return stages;
  for (const board of stages) {
    const step = missing(board, on);
    if (step) stages.push({ ...moved(board, step), past: [] });
  }
  return stages;
}
