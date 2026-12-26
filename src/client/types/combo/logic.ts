import { DIRS } from "../../../core/room.ts";
import {
  type ComboMove,
  gameOf,
  type Hall,
  heightOf,
  type Mechanic,
  type State,
} from "../../../core/types/combo-sim.ts";
import type { Spot } from "../../board/isoTurn.ts";
import { adjacentDir, type Dir } from "../../board/steps.ts";

// The pure part of the Challenge Rooms board: what the names of its items mean,
// the move of a tap, and the way of each piece as the clock takes it. What a move
// does is asked of the core and read off its trace. No DOM, no i18n.

type Walker = State["walkers"][number];

const walkerOf = ({ walkers }: State): Walker => walkers[0] as Walker;

/** The letter that uses thing `n` of a mechanic, `n` as in `Hall.taps`. */
export const letterOf = (
  { taps }: Hall,
  mechanic: Mechanic,
  n: number,
): string | undefined =>
  taps.find((tap) => tap.mechanic === mechanic && tap.n === n)?.letter;

/** The index in `boxes` of the block on rail `n`. */
export const blockAt = ({ boxes, rails }: Hall, n: number): number =>
  boxes.length - rails.length + n;

/** The turntable whose arm or middle `cell` is, or -1. */
export const wheelAt = ({ wheels }: Hall, cell: number): number =>
  wheels.findIndex((w) => w.cell === cell || w.arms.includes(cell));

// ---- items --------------------------------------------------------------

/** An item is named by its kind and then by numbers, the first its cell or index. */
const partsOf = (id: string) => {
  const [kind = "", ...rest] = id.split(" ");
  const [n = -1, part = -1] = rest.map(Number);
  return { kind, n, part };
};

/** The kinds of items that stand for a cell. */
const CELLS: Record<
  string,
  (hall: Hall, state: State, n: number, part: number) => number
> = {
  cell: (_hall, _state, n) => n,
  gem: (_hall, _state, n) => n,
  fan: (_hall, _state, n) => n,
  block: (hall, { boxes }, n) => boxes[blockAt(hall, n)]?.cell ?? -1,
  hub: ({ wheels }, _state, n) => wheels[n]?.cell ?? -1,
  arm: ({ wheels }, { turns }, n, part) =>
    wheels[n]?.arms[(part + (turns[n] ?? 0)) % 4] ?? -1,
};

/** The cell of an item now; -1 for one that is only there to be used. */
export function cellOf(hall: Hall, state: State, id: string): number {
  const { kind, n, part } = partsOf(id);
  return CELLS[kind]?.(hall, state, n, part) ?? -1;
}

/** The item the walker stands on. */
export function under(hall: Hall, state: State): string {
  const { cell, z } = walkerOf(state);
  const block = hall.rails.findIndex((_, n) => {
    const b = state.boxes[blockAt(hall, n)];
    return b?.cell === cell && b.z + 1 === z;
  });
  if (block >= 0) return `block ${block}`;
  const n = wheelAt(hall, cell);
  if (n < 0) return `cell ${cell}`;
  const side = hall.wheels[n]?.arms.indexOf(cell) ?? -1;
  return side < 0
    ? `hub ${n}`
    : `arm ${n} ${(side + 4 - ((state.turns[n] ?? 0) % 4)) % 4}`;
}

// ---- taps ---------------------------------------------------------------

/** What uses the thing that an item is a part of. */
const USES: Record<string, Mechanic> = {
  block: "rails",
  send: "rails",
  well: "wheel",
  disc: "wheel",
  hub: "wheel",
  arm: "wheel",
  button: "wheel",
};

/** The glides among some moves, each with its stops. */
const glidesIn = (moves: readonly ComboMove[]) =>
  moves.flatMap(({ letter, uses, trace }) => {
    const stops = trace.walkers[0];
    return stops && uses.includes("wind")
      ? [{ dir: letter as Dir, stops }]
      : [];
  });

/**
 * The move of a tapped item. One that is no cell, such as a button or the far
 * end of a rail, is there to be used, and so is what the walker stands on. Any
 * other is a step if it is beside the walker and one can get onto it, else its
 * use, else the glide that goes over it. Undefined: none of all these.
 */
export function letterOn(
  hall: Hall,
  state: State,
  id: string,
): string | undefined {
  const { kind, n } = partsOf(id);
  if (kind === "land") return DIRS[n];
  const mechanic = USES[kind];
  const use = mechanic && letterOf(hall, mechanic, n);
  const cell = cellOf(hall, state, id);
  const { cell: at } = walkerOf(state);
  if (cell < 0 || cell === at) return use;
  const moves = gameOf(hall).moves(state);
  const step = adjacentDir(hall.w, hall.h, at, cell);
  if (step && moves.some((m) => m.letter === step)) return step;
  const glide = glidesIn(moves).find(({ stops }) =>
    stops.some((s) => s.cell === cell),
  );
  return use ?? glide?.dir;
}

/**
 * For each way of `DIRS` where its glide comes to rest, but only on something
 * whose own tap is a use: there the mark takes the tap that glides. Else null.
 */
export function landsOf(hall: Hall, state: State): (Walker | null)[] {
  const moves = gameOf(hall).moves(state);
  return DIRS.map((dir) => {
    const end = moves.find(
      ({ letter, uses }) => letter === dir && uses.includes("wind"),
    )?.state;
    if (!end || walkerOf(end).cell === walkerOf(state).cell) return null;
    const tap = letterOn(hall, state, under(hall, end));
    return tap === dir ? null : walkerOf(end);
  });
}

/**
 * The blocks that their rail sends: those that can go while a tap on the block
 * itself is a step onto it.
 */
export function sentOf(hall: Hall, state: State): boolean[] {
  const moves = gameOf(hall).moves(state);
  return hall.rails.map((_, n) => {
    const letter = letterOf(hall, "rails", n);
    return (
      letterOn(hall, state, `block ${n}`) !== letter &&
      moves.some((m) => m.letter === letter)
    );
  });
}

// ---- ways ---------------------------------------------------------------

/** The move that led to a state, and the state before it. */
export type Came = { before: State; move: ComboMove };

/** The move `letter` from `before`, or null when it is refused. */
export function cameOf(hall: Hall, before: State, letter: string): Came | null {
  const move = gameOf(hall)
    .moves(before)
    .find((m) => m.letter === letter);
  return move ? { before, move } : null;
}

/** How many cells the glide of a move goes over, without a throw at its end. */
export function glidden(hall: Hall, { before, move }: Came): number {
  const glide = cameOf({ ...hall, springs: {} }, before, move.letter);
  const stops = glide?.move.trace.walkers[0]?.slice(1) ?? [];
  return new Set(stops.map(({ cell }) => cell)).size;
}

const spotOf = (
  { w }: Hall,
  { cell, z }: { cell: number; z: number },
): Spot => ({ x: cell % w, y: Math.floor(cell / w), z });

/**
 * The stops as places, with a corner where one goes up to the next cell, or down
 * by more than a glide does: straight on it would cut through the edge.
 */
const cornered = (hall: Hall, stops: readonly Walker[]): Spot[] =>
  stops.flatMap((b, i) => {
    const a = stops[i - 1];
    const to = spotOf(hall, b);
    if (!a || a.cell === b.cell || (b.z <= a.z && b.z >= a.z - 1)) return [to];
    const corner =
      b.z > a.z ? { cell: a.cell, z: b.z } : { cell: b.cell, z: a.z };
    return [spotOf(hall, corner), to];
  });

/**
 * The stops of the walker when a move takes it further than a step, from where
 * it was to where it comes to rest, else null. A step onto a fan is one too: over
 * the higher of the two floors, and up.
 */
export function stopsOf(hall: Hall, { before, move }: Came): Spot[] | null {
  const flight = move.trace.walkers[0];
  if (flight) return cornered(hall, flight);
  const [was, now] = [walkerOf(before), walkerOf(move.state)];
  const [from, to] = [
    { cell: was.cell, z: heightOf(hall, before, was) },
    { cell: now.cell, z: heightOf(hall, move.state, now) },
  ];
  if (from.cell === to.cell || to.z === now.z) return null;
  const over = { cell: to.cell, z: Math.max(from.z, now.z) };
  return cornered(hall, [from, over, to]);
}

/** The stops as the `via` of a piece: seen from the last one, without it. */
export const viaOf = (stops: readonly Spot[]): Spot[] => {
  const end = stops[stops.length - 1] as Spot;
  return stops
    .slice(0, -1)
    .map(({ x, y, z }) => ({ x: x - end.x, y: y - end.y, z: z - end.z }));
};

/** Every glide from where the walker is, with its way through the air. */
export const glidesOf = (hall: Hall, state: State) =>
  glidesIn(gameOf(hall).moves(state)).map(({ dir, stops }) => ({
    dir,
    stops: cornered(hall, stops),
  }));

/** From where the block on rail `n` is to its other end. */
export function nextOf(hall: Hall, n: number, isGone: boolean): Spot {
  const stops = hall.rails[n]?.stops ?? [];
  const [a, b] = [stops[0], stops[stops.length - 1]];
  if (!a || !b) return { x: 0, y: 0, z: 0 };
  const [from, to] = [a, b].map((s) => spotOf(hall, s)) as [Spot, Spot];
  const by = isGone ? -1 : 1;
  return {
    x: by * (to.x - from.x),
    y: by * (to.y - from.y),
    z: by * (to.z - from.z),
  };
}

const NEXT = { U: "R", R: "D", D: "L", L: "U" } as const;

/**
 * The way the walker looks: that of its last step, or the one a spring threw it
 * after that, turned with the turntable it stands on; a ride keeps it.
 */
export function facingOf(hall: Hall, moves: string): Dir {
  const game = gameOf(hall);
  let state = game.start;
  let dir: Dir = "D";
  for (const letter of moves) {
    const move = game.moves(state).find((m) => m.letter === letter);
    if (!move) break;
    const { cell } = walkerOf(state);
    if (letterOf(hall, "wheel", wheelAt(hall, cell)) === letter)
      dir = NEXT[dir];
    const step = DIRS.find((d) => d === letter);
    if (step) {
      dir = step;
      let from = cell;
      for (const stop of move.trace.walkers[0] ?? []) {
        dir = adjacentDir(hall.w, hall.h, from, stop.cell) ?? dir;
        from = stop.cell;
      }
    }
    state = move.state;
  }
  return dir;
}
