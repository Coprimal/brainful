import {
  type Boxed,
  beside,
  DIRS,
  topOf as heightIn,
  WELL,
} from "../../../core/room.ts";
import {
  type Box,
  type ComboMove,
  FORCE,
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

/** The letter that uses box `n`: only a crate for a bubble and one that goes back. */
export const crateLetter = (hall: Hall, n: number): string | undefined =>
  letterOf(hall, "bubble", n) ?? letterOf(hall, "rewind", n);

/** The turntable whose arm or middle `cell` is, or -1. */
export const wheelAt = ({ wheels }: Hall, cell: number): number =>
  wheels.findIndex((w) => w.cell === cell || w.arms.includes(cell));

/** How high a cell is with what lies in it, walkers aside. */
export const topAt = (
  { floor, water, boxes }: Pick<State, "floor" | "water" | "boxes">,
  cell: number,
): number => Math.max(water, heightIn({ ground: [...floor] }, boxes, cell));

/** The box that a piece stands right on, or -1. */
export const boxUnder = ({ boxes }: State, { cell, z }: Boxed): number =>
  boxes.findIndex((b) => b.cell === cell && b.z + 1 === z);

/** The rail whose block takes a piece along that is stacked on it, or -1. */
export function railUnder(hall: Hall, state: State, piece: Boxed): number {
  const blocks = blockAt(hall, 0);
  let n = boxUnder(state, piece);
  while (n >= 0 && n < blocks) n = boxUnder(state, state.boxes[n] as Box);
  return n < 0 ? -1 : n - blocks;
}

/** How high it is under box `n`, without what is on it. */
export function restOf({ floor, water, boxes }: State, n: number): number {
  const { cell, z } = boxes[n] as Box;
  const low = boxes.filter((b) => b.z < z);
  return topAt({ floor, water, boxes: low }, cell);
}

/** Whether nothing stands on box `n`, the walker aside. */
const isFree = ({ boxes }: State, n: number): boolean => {
  const { cell, z } = boxes[n] as Box;
  return !boxes.some((b) => b.cell === cell && b.z > z);
};

// ---- items --------------------------------------------------------------

/** An item is named by its kind and then by numbers, the first its cell or index. */
const partsOf = (id: string) => {
  const [kind = "", ...rest] = id.split(" ");
  const [n = -1, part = -1] = rest.map(Number);
  return { kind, n, part };
};

const isMetal = ({ boxes }: Hall, n: number): boolean =>
  ["+", "-"].includes(boxes[n]?.kind ?? "");

/** The item that box `n` is. */
export function boxId(hall: Hall, n: number): string {
  const blocks = blockAt(hall, 0);
  if (n >= blocks) return `block ${n - blocks}`;
  return `${isMetal(hall, n) ? "metal" : "crate"} ${n}`;
}

const cellOfBox = (_hall: Hall, { boxes }: State, n: number) =>
  boxes[n]?.cell ?? -1;

/** The kinds of items that stand for a cell. */
const CELLS: Record<
  string,
  (hall: Hall, state: State, n: number, part: number) => number
> = {
  cell: (_hall, _state, n) => n,
  gem: (_hall, _state, n) => n,
  fan: (_hall, _state, n) => n,
  plate: (_hall, _state, n) => n,
  knob: (_hall, _state, n) => n,
  post: (_hall, _state, n) => n,
  lift: (_hall, _state, n) => n,
  crate: cellOfBox,
  metal: cellOfBox,
  copy: (_hall, { boxes }, n) => boxes[n]?.was?.cell ?? -1,
  block: (hall, state, n) => cellOfBox(hall, state, blockAt(hall, n)),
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
  const box = boxUnder(state, walkerOf(state));
  if (box >= 0) return boxId(hall, box);
  const { cell } = walkerOf(state);
  if (hall.pairs.some(({ plate }) => plate === cell)) return `plate ${cell}`;
  if (hall.pairs.some(({ lifts }) => lifts.includes(cell)))
    return `lift ${cell}`;
  const n = wheelAt(hall, cell);
  if (n < 0) return `cell ${cell}`;
  const side = hall.wheels[n]?.arms.indexOf(cell) ?? -1;
  return side < 0
    ? `hub ${n}`
    : `arm ${n} ${(side + 4 - ((state.turns[n] ?? 0) % 4)) % 4}`;
}

// ---- taps ---------------------------------------------------------------

/** What uses the thing that an item is a part of, but for the boxes. */
const USES: Record<string, Mechanic> = {
  block: "rails",
  send: "rails",
  well: "wheel",
  disc: "wheel",
  hub: "wheel",
  arm: "wheel",
  button: "wheel",
};

/** The items of a loose box: itself, its old place, and the sides of both. */
const LOOSE = ["crate", "metal", "copy", "side", "back"];

/** What uses an item; a box without a use is a part of the block under it. */
function useOf(hall: Hall, state: State, kind: string, n: number) {
  const mechanic = USES[kind];
  if (mechanic) return letterOf(hall, mechanic, n);
  const box = LOOSE.includes(kind) && state.boxes[n];
  if (!box) return undefined;
  const rail = railUnder(hall, state, box);
  return crateLetter(hall, n) ?? letterOf(hall, "rails", rail);
}

/** The glides among some moves, each with its stops. */
const glidesIn = (moves: readonly ComboMove[]) =>
  moves.flatMap(({ letter, uses, trace }) => {
    const stops = trace.walkers[0];
    return stops && uses.includes("wind")
      ? [{ dir: letter as Dir, stops }]
      : [];
  });

/** The ways metal can fly now: which box, from how high, and over which cells. */
export const flightsIn = (moves: readonly ComboMove[]) =>
  DIRS.flatMap((dir) => {
    const move = moves.find(({ letter }) => letter === FORCE[dir]);
    return Object.entries(move?.trace.boxes ?? {}).map(([n, stops]) => ({
      dir,
      n: Number(n),
      z: stops[0]?.z ?? 0,
      // It drops in the last one.
      lane: [...new Set(stops.slice(1).map(({ cell }) => cell))],
    }));
  });

/** The way a letter points the magnet, or undefined. */
export const forceOf = (letter: string): Dir | undefined =>
  DIRS.find((dir) => FORCE[dir] === letter);

/** What the magnet meets on the walker's level: metal or -1, and how far off. */
export function aimOf(hall: Hall, state: State, dir: Dir) {
  const { cell: at, z } = walkerOf(state);
  let cells = 0;
  let cell = beside(hall, at, dir);
  for (; cell >= 0; cell = beside(hall, cell, dir)) {
    const n = state.boxes.findIndex((b) => b.cell === cell && b.z === z);
    if (isMetal(hall, n)) return { n, cells };
    if (topAt(state, cell) > z) break;
    cells++;
  }
  return { n: -1, cells };
}

/** The way from one cell to another in its row or column, or null. */
export function dirTo(w: number, from: number, to: number): Dir | null {
  const dx = (to % w) - (from % w);
  const dy = Math.floor(to / w) - Math.floor(from / w);
  if ((dx === 0) === (dy === 0)) return null;
  if (dx !== 0) return dx < 0 ? "L" : "R";
  return dy < 0 ? "U" : "D";
}

/** The "move" of a tap on metal `n` behind another piece: always refused. */
export const behindOf = (letter: string): number =>
  letter.startsWith("!") ? Number(letter.slice(1)) : -1;

/** A tap on metal that can't fly: the magnet tries it, if it is in line. */
function triedOn(hall: Hall, state: State, n: number): string | undefined {
  const cell = cellOfBox(hall, state, n);
  const dir = dirTo(hall.w, walkerOf(state).cell, cell);
  if (!dir) return undefined;
  const hit = aimOf(hall, state, dir).n;
  return hit === n || hit < 0 ? FORCE[dir] : `!${n}`;
}

/**
 * The move of a tapped item. One that is no cell, such as a button, the side of
 * a crate or the far end of a rail, is there to be used, and so is what the
 * walker stands on. Any other is a step if it is beside the walker and one can
 * get onto it, else its use, else the glide that goes over it, else the metal
 * that would fly over it. Undefined: none of all these.
 */
export function letterOn(
  hall: Hall,
  state: State,
  id: string,
): string | undefined {
  const { kind, n } = partsOf(id);
  if (kind === "land") return DIRS[n];
  if (kind === "fly") return FORCE[DIRS[n] as Dir];
  const use = useOf(hall, state, kind, n);
  const cell = cellOf(hall, state, id);
  const { cell: at } = walkerOf(state);
  if (cell < 0 || cell === at) return use;
  const moves = gameOf(hall).moves(state);
  const step = adjacentDir(hall.w, hall.h, at, cell);
  if (step && moves.some((m) => m.letter === step)) return step;
  const flights = flightsIn(moves);
  const flight = kind === "metal" && flights.find((f) => f.n === n);
  if (flight) return FORCE[flight.dir];
  const glide = glidesIn(moves).find(({ stops }) =>
    stops.some((s) => s.cell === cell),
  );
  const over = flights.find(({ lane }) => lane.includes(cell));
  return (
    use ??
    glide?.dir ??
    (over && FORCE[over.dir]) ??
    (kind === "metal" ? triedOn(hall, state, n) : undefined)
  );
}

/** The way that a tap on the top of box `n` pushes it, or undefined. */
export function pushOf(hall: Hall, state: State, n: number): Dir | undefined {
  const letter = letterOn(hall, state, boxId(hall, n));
  const dir = DIRS.find((d) => d === letter);
  const move = gameOf(hall)
    .moves(state)
    .find((m) => m.letter === dir);
  return move && move.state.boxes[n]?.cell !== state.boxes[n]?.cell
    ? dir
    : undefined;
}

/**
 * For each way of `DIRS` where its glide comes to rest, but only on something
 * whose own tap is a use: there the mark takes the tap that glides. Else null.
 */
export function landsOf(hall: Hall, state: State): (Walker | null)[] {
  const moves = gameOf(hall).moves(state);
  return DIRS.map((dir) => {
    // Before a lift goes up with it.
    const end = moves.find(
      ({ letter, uses }) => letter === dir && uses.includes("wind"),
    )?.trace.landed;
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

// ---- refused moves ------------------------------------------------------

/** The crate that is held down when the bubble of `n` can't come or pop. */
export const heldBy = (state: State, n: number): number =>
  isFree(state, n) ? state.up : n;

/** The items that keep the block on rail `n` from starting. */
export function inWay(hall: Hall, state: State, n: number): string[] {
  const { boxes, gone } = state;
  const { stops = [] } = hall.rails[n] ?? {};
  const way = (gone[n] ? [...stops].reverse() : stops).map(({ cell }) => cell);
  const isOther = (piece: Boxed) => railUnder(hall, state, piece) !== n;
  const isIn = (piece: Boxed) =>
    way.slice(1).includes(piece.cell) && isOther(piece);
  const me = walkerOf(state);
  // No two rails share a cell, so no block is ever in the way of another.
  const loose = boxes.slice(0, blockAt(hall, 0));
  return [
    ...loose.flatMap((b, i) => (isIn(b) ? [boxId(hall, i)] : [])),
    ...(isIn(me) || (me.cell === way[0] && isOther(me))
      ? [under(hall, state)]
      : []),
  ];
}

/** Whether a refused step is a glide that finds no place to land. */
function isLostGlide(hall: Hall, state: State, letter: string): boolean {
  const dir = DIRS.find((d) => d === letter);
  if (!dir || !hall.fans.length) return false;
  const me = walkerOf(state);
  const cell = beside(hall, me.cell, dir);
  if (cell < 0) return false;
  const deep = heightOf(hall, state, me) - 2;
  return state.floor[cell] === WELL ? deep >= 0 : topAt(state, cell) <= deep;
}

export type Reason = "held" | "last" | "new" | "taken" | "hidden" | "land";

/** Why a letter is refused, where the board can't show it. */
export function whyNot(
  hall: Hall,
  state: State,
  letter: string,
): Reason | undefined {
  if (behindOf(letter) >= 0) return "hidden";
  const { mechanic, n = -1 } = hall.taps.find((t) => t.letter === letter) ?? {};
  if (mechanic === "bubble")
    return heldBy(state, n) === n && state.up !== n ? "held" : "last";
  if (mechanic === "rewind")
    return !state.boxes[n]?.was ? "new" : isFree(state, n) ? "taken" : "held";
  return isLostGlide(hall, state, letter) ? "land" : undefined;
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
 * by more than `fall`, as far as a glide does: straight on it would cut through
 * the edge.
 */
const cornered = (hall: Hall, stops: readonly Boxed[], fall = 1): Spot[] =>
  stops.flatMap((b, i) => {
    const a = stops[i - 1];
    const to = spotOf(hall, b);
    if (!a || a.cell === b.cell || (b.z <= a.z && b.z >= a.z - fall))
      return [to];
    const corner =
      b.z > a.z ? { cell: a.cell, z: b.z } : { cell: b.cell, z: a.z };
    return [spotOf(hall, corner), to];
  });

/** The way of a crate that goes back, and of who stands on it. */
const backOf = (hall: Hall, { uses }: ComboMove, from: Boxed, to: Boxed) =>
  uses.includes("rewind") && from.cell !== to.cell
    ? cornered(hall, [from, to], 0)
    : null;

/**
 * The stops of the walker when a move takes it further than a step, from where
 * it was to where it comes to rest, before the lifts move; else null. A step onto
 * a fan is one too: over the higher of the two floors, and up.
 */
export function stopsOf(hall: Hall, { before, move }: Came): Spot[] | null {
  const { landed, walkers } = move.trace;
  if (walkers[0]) return cornered(hall, walkers[0]);
  const [was, now] = [walkerOf(before), walkerOf(landed)];
  const back = backOf(hall, move, was, now);
  if (back) return back;
  const [from, to] = [
    { cell: was.cell, z: heightOf(hall, before, was) },
    { cell: now.cell, z: heightOf(hall, landed, now) },
  ];
  if (from.cell === to.cell || to.z === now.z) return null;
  const over = { cell: to.cell, z: Math.max(from.z, now.z) };
  return cornered(hall, [from, over, to]);
}

/**
 * The stops as the `via` of a piece: seen from the last one, without it, or from
 * where a lift then takes it, `late` steps higher.
 */
export const viaOf = (stops: readonly Spot[], late = 0): Spot[] => {
  const end = stops[stops.length - 1] as Spot;
  return stops.slice(0, -1).map(({ x, y, z }) => ({
    x: x - end.x,
    y: y - end.y,
    z: z - end.z - late,
  }));
};

/** How a move takes a piece to its place: see `Place` in isoTurn.ts. */
type Way = { via: Spot[] | undefined; late: number | undefined };

const wayOf = (stops: Spot[] | null, late: number): Way => ({
  via: stops ? viaOf(stops, late) : undefined,
  late: late || undefined,
});

/** The way of box `n`. */
export function boxWay(hall: Hall, { before, move }: Came, n: number): Way {
  const { landed, boxes } = move.trace;
  const [from, to, end] = [before, landed, move.state].map(
    (s) => s.boxes[n],
  ) as [Box, Box, Box];
  const flight = boxes[n];
  return wayOf(
    flight ? cornered(hall, flight) : backOf(hall, move, from, to),
    end.z - to.z,
  );
}

/** The way of the walker. */
export function walkerWay(hall: Hall, came: Came): Way {
  const { state, trace } = came.move;
  const [to, end] = [trace.landed, state].map((s) =>
    heightOf(hall, s, walkerOf(s)),
  ) as [number, number];
  return wayOf(stopsOf(hall, came), end - to);
}

/** Every glide from where the walker is, with its way through the air. */
export const glidesOf = (hall: Hall, state: State) =>
  glidesIn(gameOf(hall).moves(state)).map(({ dir, stops }) => ({
    dir,
    stops: cornered(hall, stops),
  }));

/** By how many steps a lift moves the floor of `cell`. */
export const liftedBy = ({ move }: Came, cell: number): number =>
  (move.state.floor[cell] ?? 0) - (move.trace.landed.floor[cell] ?? 0);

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
 * The way the walker looks: that of its last step or of the magnet, or the one a
 * spring threw it after that, turned with the turntable it stands on; a ride keeps it.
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
    const step = DIRS.find((d) => d === letter) ?? forceOf(letter);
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
