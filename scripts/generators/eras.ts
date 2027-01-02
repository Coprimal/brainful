// Makes rooms of Then and Now: a random map with walls, ruins, saplings and
// crates, and the flag on the cell that is the most work to get to. No cell
// counts that one comes to without a push in the past. Of two crates both are
// needed: there is no way without one of them. A single crate is needed or in
// the way: without it the fewest moves are not as many. Small changes then make
// the room harder, and saplings and ruins that are neither part of the way nor
// make a trap become floor. What counts in the end is measured on the fewest
// moves that win.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  beside,
  DIRS,
  HINT_BUDGET,
  type Move,
  type RoomGame,
  SOLVE_BUDGET,
  search,
} from "../../src/core/room.ts";
import { direct, type ErasData, idle } from "../../src/core/types/eras.ts";
import {
  gameOf as gameOfPlace,
  type Place,
  parsePlace,
  type State,
} from "../../src/core/types/eras-sim.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Measured, type Range, turned } from "./room-kit.ts";

/** What the rooms of an aim are like: the size table, and how they are drawn. */
type Shape = {
  side: Range;
  crates: number;
  moves: Range;
  /** Pushes in the past, and in both times. */
  past: Range;
  pushes: Range;
  /** How many of 100 positions are lost. */
  lost: Range;
  /** A room is made harder up to an effort drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: [4, 4],
    crates: 1,
    moves: [6, 9],
    past: [1, 1],
    pushes: [1, 3],
    lost: [0, 0],
    target: [9, 12],
  },
  medium: {
    side: [5, 5],
    crates: 1,
    moves: [13, 20],
    past: [2, 4],
    pushes: [5, 9],
    lost: [15, 50],
    target: [22, 30],
  },
  hard: {
    side: [6, 6],
    crates: 2,
    moves: [35, 60],
    past: [3, 9],
    pushes: [9, 20],
    lost: [15, 50],
    target: [55, 75],
  },
};

/** What a cell of a random map is: often plain floor. */
const CELLS = "...##rrtt";

/** A room with more positions is not looked at. */
const POSITIONS = 6_000;
/**
 * Changes tried for each point of effort that a room has got to, and for sixty
 * more: most rooms that get harder slowly never get there.
 */
const PACE = 8;
/** Maps drawn for a start before the try is given up. */
const STARTS = 10_000;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;
/** Taken off the effort for each crate that does nothing. */
const NOT_NEEDED = 40;

/** The prompts of the hand-made levels: for any room, and for two kinds. */
const ANY =
  "Jump between two times. A crate you push in the past stands elsewhere now. Reach the flag in the present.";
const SAPLING =
  "A crate on a sapling in the past means no tree now. Reach the flag in the present.";
const TWO_CRATES = "Two crates, two times. Reach the flag in the present.";

type Way = { moves: number; past: number };

/** More of the fewest moves, for what an aim asks. */
type FullWay = Way & {
  pushes: number;
  /** Whether one cannot but go over a sapling's cell now, under no tree. */
  isOverSapling: boolean;
};

/** The game with numbers for its keys: looking them up is most of the work. */
const gameOf = (place: Place): RoomGame<State> => ({
  ...gameOfPlace(place),
  key: (state) => {
    let n = state.at * 2 + (state.era === "now" ? 1 : 0);
    // One crate is as good as another, so their order does not count.
    for (const [a = 0, b = 0] of [state.then, state.now]) {
      n = (n * 36 + Math.min(a, b)) * 36 + Math.max(a, b);
    }
    return n;
  },
});

/**
 * The fewest moves that win, and of each count the least that a way of so many
 * moves has: so both are the same however the room lies. Null when no way is
 * known. `countsOf` says what one move adds to each of the `counts` numbers.
 */
function fewest<State>(
  game: RoomGame<State>,
  counts: number,
  countsOf: (from: State, move: Move<State>) => number[],
): { moves: number; least: number[] } | null {
  type Node = { state: State; least: number[] };
  const lower = (a: number[], b: number[]) =>
    a.map((n, i) => Math.min(n, b[i] ?? n));
  const start = { state: game.start, least: new Array<number>(counts).fill(0) };
  const had = new Set([game.key(game.start)]);
  let ring: Node[] = [start];
  for (let moves = 1; ring.length > 0; moves++) {
    const next = new Map<string | number, Node>();
    let won: number[] | null = null;
    for (const from of ring) {
      for (const move of game.moves(from.state)) {
        const key = game.key(move.state);
        if (had.has(key)) continue;
        const more = countsOf(from.state, move);
        const least = more.map((n, i) => n + (from.least[i] ?? 0));
        const old = next.get(key);
        if (game.isWon(move.state)) won = lower(won ?? least, least);
        else if (old) old.least = lower(old.least, least);
        else next.set(key, { state: move.state, least });
      }
    }
    if (won) return { moves, least: won };
    for (const key of next.keys()) had.add(key);
    if (had.size > SOLVE_BUDGET) return null;
    ring = [...next.values()];
  }
  return null;
}

/** The fewest moves that win, and the fewest pushes in so many moves. */
function wayOf(place: Place): FullWay | null {
  const way = fewest(gameOf(place), 3, (from, { state, isUse }) => {
    const { era, at } = state;
    const isPush = era === from.era && state[era] !== from[era];
    const isOver = era === "now" && place.cells[at] === "t";
    return [isUse, isPush, isOver].map(Number);
  });
  if (!way) return null;
  const [past = 0, pushes = 0, over = 0] = way.least;
  return { moves: way.moves, past, pushes, isOverSapling: over > 0 };
}

const effortFrom = ({ moves, past }: Way, crates: number): number =>
  moves + 3 * past + 5 * (crates - 1);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const place = parsePlace(data);
  const way = place && wayOf(place);
  if (!way) throw new Error("effortOf: a room without a known way");
  return effortFrom(way, place.crates.length);
}

const lying = (data: ErasData, turn: Turn): ErasData =>
  turned(data, ["rows"], turn);

/** The least text over the 8 turns. */
const sameOf = (data: ErasData): string =>
  TURNS.map((turn) => canonical(lying(data, turn))).sort((a, b) =>
    a < b ? -1 : 1,
  )[0] ?? "";

const dataOf = ({ w, h, cells }: Place): ErasData => ({
  rows: Array.from({ length: h }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  ),
});

const placeOf = (w: number, h: number, cells: string[]): Place => ({
  w,
  h,
  cells,
  start: cells.indexOf("S"),
  flag: cells.indexOf("F"),
  crates: cells.flatMap((c, i) => (c === "B" ? [i] : [])),
});

const without = ({ w, h, cells }: Place, cell: number): Place =>
  placeOf(
    w,
    h,
    cells.map((c, i) => (i === cell ? "." : c)),
  );

// The tables of `firstWays`. Each call fills them anew and is done with them
// before the next one starts, so nothing stays from one room to another.
const SLOTS = 1 << 14;
const FREE = 2 ** 32 - 1;
const table = new Uint32Array(SLOTS);
const queue = new Uint32Array(POSITIONS);
const movesTo = new Int32Array(POSITIONS);
const pastTo = new Int32Array(POSITIONS);

/**
 * For each cell the fewest moves that bring one there in the present, or null
 * above POSITIONS. The rules are those of `gameOf`, its flag left out, only
 * faster: this is what `harder` does most of the time. `hasPast`: crates can be
 * pushed in the past. A position is one number: the walker's cell, the time,
 * and the cells of the crates then and now, each pair in order. The largest is
 * 36 x 2 x 36^4, below 2^32.
 */
function firstWays(place: Place, hasPast = true): Map<number, Way> | null {
  const { cells, crates } = place;
  const count = crates.length;
  const near = cells.flatMap((_, i) =>
    DIRS.map((dir) => beside(place, i, dir)),
  );
  /** Of the position looked at: the crates then, and after them those now. */
  const spots = [...crates, ...crates];
  const first = new Map<number, Way>();
  table.fill(FREE);
  let size = 0;
  /** The crate on a cell then (`era` 0) or now (1), or -1. */
  const crateAt = (era: number, cell: number) => {
    for (let n = era * count; n < (era + 1) * count; n++) {
      if (spots[n] === cell) return n;
    }
    return -1;
  };
  const isBlocked = (era: number, cell: number) => {
    const c = cells[cell];
    if (era === 0) return c === "#" || c === "r";
    return c === "#" || (c === "t" && crateAt(0, cell) < 0);
  };
  /** Adds a position with the crates as in `spots`; false without room. */
  const add = (at: number, era: number, last: number, past: number) => {
    let key = at * 2 + era;
    for (let n = 0; n < 2 * count; n += count) {
      const [a, b] = [spots[n] as number, spots[n + count - 1] as number];
      key = (key * 36 + Math.min(a, b)) * 36 + Math.max(a, b);
    }
    let slot = Math.imul(key, 0x9e3779b1) >>> 18;
    for (; table[slot] !== FREE; slot = (slot + 1) % SLOTS) {
      if (table[slot] === key) return true;
    }
    if (size === POSITIONS) return false;
    table[slot] = key;
    queue[size] = key;
    movesTo[size] = last < 0 ? 0 : (movesTo[last] as number) + 1;
    pastTo[size] = last < 0 ? 0 : (pastTo[last] as number) + past;
    size++;
    return true;
  };
  const read = (key: number) => {
    if (count === 0) return key;
    let rest = key;
    for (const n of [1, 0]) {
      // A single crate was written twice.
      spots[n * count + count - 1] = rest % 36;
      rest = Math.floor(rest / 36);
      spots[n * count] = rest % 36;
      rest = Math.floor(rest / 36);
    }
    return rest;
  };
  add(place.start, 1, -1, 0);
  for (let q = 0; q < size; q++) {
    const rest = read(queue[q] as number);
    const [at, era] = [rest >> 1, rest & 1];
    if (era === 1 && !first.has(at)) {
      first.set(at, { moves: movesTo[q] as number, past: pastTo[q] as number });
    }
    for (let d = 0; d < 4; d++) {
      const to = near[at * 4 + d] as number;
      if (to < 0 || isBlocked(era, to)) continue;
      const k = crateAt(era, to);
      if (k < 0) {
        if (!add(to, era, q, 0)) return null;
        continue;
      }
      const behind = near[to * 4 + d] as number;
      const isStuck =
        behind < 0 || crateAt(era, behind) >= 0 || isBlocked(era, behind);
      if (isStuck || (era === 0 && !hasPast)) continue;
      spots[k] = behind;
      // What the past becomes, the present is.
      if (era === 0)
        for (let n = 0; n < count; n++) spots[count + n] = spots[n] as number;
      const isAdded = add(to, era, q, 1 - era);
      read(queue[q] as number);
      if (!isAdded) return null;
    }
    const other = 1 - era;
    if (isBlocked(other, at) || crateAt(other, at) >= 0) continue;
    if (!add(at, other, q, 0)) return null;
  }
  return first;
}

/** Whether a line at the border is all wall: the map would be smaller. */
function hasWallLine(place: Place): boolean {
  const { rows } = dataOf(place);
  const columns = [...(rows[0] ?? "")].map((_, x) =>
    rows.map((row) => row[x]).join(""),
  );
  return [rows[0], rows.at(-1), columns[0], columns.at(-1)].some(
    (line) => line !== undefined && /^#*$/.test(line),
  );
}

/**
 * Whether a crate does nothing, by the fewest moves with it and without it (none
 * when there is no way): one of two is to be needed, a single one may also be in
 * the way.
 */
const isSpare = (crates: number, moves: number, without?: number): boolean =>
  crates > 1 ? without !== undefined : without === moves;

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place.
 */
function flagged(
  place: Place,
  least: number,
  most: number,
): Measured<Place> | null {
  if (hasWallLine(place)) return null;
  const bare = without(place, place.flag);
  const { w, h, crates, cells } = bare;
  const ways = [...(firstWays(bare) ?? [])].flatMap(([flag, way]) => {
    const effort = effortFrom(way, crates.length);
    const isIn = effort >= least && effort <= most;
    return cells[flag] === "." && isIn ? [{ flag, way, effort }] : [];
  });
  const idly = ways.length > 0 && firstWays(bare, false);
  if (!idly) return null;
  const fewer = crates.map((cell) => firstWays(without(bare, cell)));
  const [best] = ways
    .filter(({ flag }) => !idly.has(flag))
    .map(({ flag, way, effort }) => {
      const spare = fewer.filter(
        (first) =>
          !first || isSpare(crates.length, way.moves, first.get(flag)?.moves),
      ).length;
      return { flag, spare, effort: effort - NOT_NEEDED * spare };
    })
    .sort((a, b) => b.effort - a.effort);
  if (!best || best.effort < least) return null;
  const withFlag = cells.map((c, i) => (i === best.flag ? "F" : c));
  const room = placeOf(w, h, withFlag);
  // No crate goes onto the flag, which `firstWays` knows nothing of.
  const way = wayOf(room);
  if (!way) return null;
  const full = effortFrom(way, crates.length);
  const effort = full - NOT_NEEDED * best.spare;
  return effort >= least && full <= most ? { room, effort } : null;
}

/**
 * A random 6 x 6 map in three parts, the start in the first, a crate in the
 * first and in the second. From one part to the next there is a sapling with a
 * ruin behind it: then the ruin is in the way, now the tree, unless a crate was
 * pushed onto the sapling. Maps that need both crates are too rare otherwise.
 */
function drawParts(next: () => number): Place {
  const cells = Array.from(
    { length: 36 },
    () => CELLS[between(next, [0, CELLS.length - 1])] ?? ".",
  );
  const set = (x: number, y: number, char: string) => {
    cells[y * 6 + x] = char;
  };
  for (let y = 0; y < 6; y++) set(2, y, "#");
  for (let x = 3; x < 6; x++) set(x, 3, "#");
  const [y, x] = [between(next, [0, 2]), between(next, [3, 5])];
  set(2, y, "t");
  set(3, y, "r");
  set(x, 3, "t");
  set(x, 4, "r");
  set(between(next, [3, 5]), between(next, [0, 2]), "B");
  const first = [0, 1].flatMap((x) => [0, 1, 2, 3, 4, 5].map((y) => [x, y]));
  const [start = [], crate = []] = shuffler(next)(first);
  set(start[0] ?? 0, start[1] ?? 0, "S");
  set(crate[0] ?? 0, crate[1] ?? 0, "B");
  const turn = TURNS[between(next, [0, TURNS.length - 1])] as Turn;
  const { rows } = lying(dataOf(placeOf(6, 6, cells)), turn);
  return placeOf(6, 6, [...rows.join("")]);
}

/** A random map with a start and its crates, no flag yet. */
function draw(next: () => number, shape: Shape): Place {
  if (shape.crates === 2) return drawParts(next);
  const side = between(next, shape.side);
  const cells = Array.from(
    { length: side * side },
    () => CELLS[between(next, [0, CELLS.length - 1])] ?? ".",
  );
  const [start, ...others] = shuffler(next)([...cells.keys()]);
  const crates = others.slice(0, shape.crates);
  return placeOf(
    side,
    side,
    cells.map((c, i) => (i === start ? "S" : crates.includes(i) ? "B" : c)),
  );
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, { w, h, cells }: Place): Place | null {
  const i = between(next, [0, cells.length - 1]);
  if (cells[i] === "S" || cells[i] === "B") return null;
  if (next() < 0.35) {
    // The start or a crate goes to another cell.
    const signs = cells.flatMap((c, k) => (c === "S" || c === "B" ? [k] : []));
    const from = signs[between(next, [0, signs.length - 1])] ?? 0;
    const moved = cells.map((c, k) =>
      k === i ? (cells[from] ?? ".") : k === from ? "." : c,
    );
    return placeOf(w, h, moved);
  }
  const char = CELLS[between(next, [0, CELLS.length - 1])] ?? ".";
  if (char === cells[i]) return null;
  return placeOf(
    w,
    h,
    cells.map((c, k) => (k === i ? char : c)),
  );
}

/** The room made harder up to `target`, or as far as it goes, not above `most`. */
function harder(
  next: () => number,
  from: Measured<Place>,
  target: number,
  most: number,
): Place {
  let [now, best] = [from, from];
  for (let n = 0; n < PACE * (best.effort + 60) && best.effort < target; n++) {
    let tried: Place | null = now.room;
    for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
      tried = changed(next, tried);
    }
    // A step down is taken too, the smaller the more often: the way up from
    // most rooms leads through an easier one.
    const least = Math.ceil(now.effort + WARMTH * Math.log(next()));
    const found = tried && flagged(tried, least, most);
    if (!found) continue;
    now = found;
    if (now.effort > best.effort) best = now;
  }
  return best.room;
}

/** The cells where neither the walker nor a crate can ever be. */
function deadCells(place: Place): Set<number> {
  const game = gameOf(place);
  const dead = new Set(place.cells.keys());
  const had = new Set([game.key(game.start)]);
  const states = [game.start];
  for (const state of states) {
    for (const cell of [state.at, ...state.then, ...state.now])
      dead.delete(cell);
    if (game.isWon(state)) continue;
    for (const { state: to } of game.moves(state)) {
      const key = game.key(to);
      if (had.has(key)) continue;
      had.add(key);
      states.push(to);
    }
  }
  return dead;
}

/**
 * Whether more than a third of the room is dead and no wall, or a whole line at
 * its border is dead: then it is a smaller room with something beside it.
 */
function hasDeadArea({ w, h, cells }: Place, dead: Set<number>): boolean {
  const row = [...Array(w).keys()];
  const column = [...Array(h).keys()].map((y) => y * w);
  const lines = [
    row,
    row.map((i) => i + (h - 1) * w),
    column,
    column.map((i) => i + w - 1),
  ];
  return (
    [...dead].filter((i) => cells[i] !== "#").length > (w * h) / 3 ||
    lines.some((line) => line.every((i) => dead.has(i)))
  );
}

/**
 * How many positions one can come to, and the keys of those that can't be won
 * any more; null when there are too many. The kit's `lostIn` only counts them.
 */
function lostOf(
  place: Place,
): { positions: number; lost: Set<string | number> } | null {
  const game = gameOf(place);
  /** For each position those that lead to it in one move. */
  const before = new Map<string | number, (string | number)[]>();
  const states = new Map([[game.key(game.start), game.start]]);
  const winning = new Set<string | number>();
  for (const [key, state] of states) {
    if (game.isWon(state)) {
      winning.add(key);
      continue;
    }
    for (const move of game.moves(state)) {
      const to = game.key(move.state);
      if (!states.has(to)) states.set(to, move.state);
      const list = before.get(to);
      if (list) list.push(key);
      else before.set(to, [key]);
    }
    if (states.size > HINT_BUDGET) return null;
  }
  for (const key of winning) {
    for (const from of before.get(key) ?? []) winning.add(from);
  }
  const lost = new Set([...states.keys()].filter((key) => !winning.has(key)));
  return { positions: states.size, lost };
}

/**
 * The room with floor for each cell of `chars` that does nothing: the fewest
 * moves and their pushes stay the same without it and `isIdle` says so, by the
 * lost positions with it and without it. Null when a room is too large.
 */
function cleaned(
  place: Place,
  chars: string,
  isIdle: (
    lost: Set<string | number>,
    without: Set<string | number>,
  ) => boolean,
): Place | null {
  const way = wayOf(place);
  let lost = lostOf(place)?.lost;
  let room = place;
  // Without one of them another may do nothing any more.
  for (let last: Place | null = null; last !== room; ) {
    last = room;
    for (const [i, c] of last.cells.entries()) {
      if (!chars.includes(c)) continue;
      const tried = without(room, i);
      // Floor closes no way, so there is one unless the budget was spent.
      const now = wayOf(tried);
      if (!way || !lost || !now) return null;
      const isSame =
        now.moves === way.moves &&
        now.past === way.past &&
        now.pushes === way.pushes;
      if (!isSame) continue;
      const left = lostOf(tried)?.lost;
      if (!left) return null;
      if (isIdle(lost, left)) [room, lost] = [tried, left];
    }
  }
  return room;
}

/** Whether some position is lost only because of what is gone in `without`. */
const isTrap = (
  lost: Set<string | number>,
  without: Set<string | number>,
): boolean => [...lost].some((key) => !without.has(key));

/**
 * What tells the room from others as it is played, two texts for each of the 8
 * turns. First with floor for each wall that does nothing, as its least turn:
 * which of them go can hang on their order. Then the start, the crates, the flag
 * and the fewest moves, which also say when a crate is pushed: with those the
 * same, other walls, ruins and saplings are no new puzzle. Null when a room is
 * too large.
 */
function playsOf(place: Place): string[] | null {
  const plays: string[] = [];
  for (const turn of TURNS) {
    const { rows } = lying(dataOf(place), turn);
    const room = placeOf(rows[0]?.length ?? 0, rows.length, [...rows.join("")]);
    const bare = cleaned(
      room,
      "#",
      (lost, without) =>
        !isTrap(lost, without) && (lost.size > 0 || without.size === 0),
    );
    const game = gameOf(room);
    const way = search(game, game.start, SOLVE_BUDGET);
    if (!bare || way.kind !== "found") return null;
    const marks = rows.join("/").replace(/[#rt]/g, ".");
    plays.push(sameOf(dataOf(bare)), `${marks} ${way.moves}`);
  }
  return plays;
}

/** Why the fewest moves are not those of `aim`, or undefined when they are. */
function wayRefusal(aim: Ranked, way: FullWay): string | undefined {
  const shape = SHAPES[aim];
  if (way.moves < shape.moves[0]) return "too short";
  if (way.moves > shape.moves[1]) return "too long";
  for (const key of ["past", "pushes"] as const) {
    if (way[key] < shape[key][0]) return "too few pushes";
    if (way[key] > shape[key][1]) return "too many pushes";
  }
  return undefined;
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  data: ErasData,
  lost: number,
): string | undefined {
  const [least, most] = SHAPES[aim].lost;
  if (lost < least) return "too few lost positions";
  if (lost > most) {
    return aim === "easy" ? "dead end" : "too many lost positions";
  }
  const isDirect = direct(data);
  if (aim === "easy") return isDirect ? undefined : "not direct";
  return isDirect ? "too plain" : undefined;
}

/** `played`: the rooms given out and known so far, as `playsOf` says them. */
const eras = (played: Set<string>): Generator => ({
  make(next, aim) {
    const shape = SHAPES[aim];
    let from: Measured<Place> | null = null;
    const target = between(next, shape.target);
    const most = aim === "hard" ? Number.POSITIVE_INFINITY : target;
    for (let n = 0; n < STARTS && !from; n++) {
      from = flagged(draw(next, shape), 0, most);
    }
    if (!from) return { no: "no start" };
    const found = harder(next, from, target, most);
    const way = wayOf(found);
    if (!way) return { no: "no way" };
    const no = wayRefusal(aim, way);
    if (no) return { no };
    const room = cleaned(
      found,
      "tr",
      (lost, without) => aim === "easy" || !isTrap(lost, without),
    );
    const counts = room && lostOf(room);
    if (!counts) return { no: "too large" };
    const { crates } = room;
    for (const cell of crates) {
      const game = gameOf(without(room, cell));
      const left = search(game, game.start, SOLVE_BUDGET);
      if (left.kind === "unknown") return { no: "too large" };
      const moves = left.kind === "found" ? left.moves.length : undefined;
      if (isSpare(crates.length, way.moves, moves)) {
        return { no: "crate not needed" };
      }
    }
    if (hasDeadArea(room, deadCells(room))) return { no: "dead area" };
    const data = dataOf(room);
    if (idle(data)) return { no: "idle" };
    const { positions } = counts;
    const lost = counts.lost.size;
    // A tree that became floor is none any more.
    const isOverSapling = wayOf(room)?.isOverSapling === true;
    // Rounded up, so that an easy room with one lost position is none.
    const share = Math.ceil((100 * lost) / positions);
    const other = refusal(aim, data, share);
    if (other) return { no: other };
    const plays = playsOf(room);
    if (!plays) return { no: "too large" };
    if (plays.some((play) => played.has(play))) return { no: "twin by play" };
    for (const play of plays) played.add(play);
    return {
      data,
      effort: effortFrom(way, room.crates.length),
      prompt:
        aim === "hard"
          ? TWO_CRATES
          : aim === "medium" && isOverSapling
            ? SAPLING
            : ANY,
      facts: {
        size: room.w,
        crates: room.crates.length,
        moves: way.moves,
        pushes: way.pushes,
        "pushes in the past": way.past,
        "over a sapling's cell": isOverSapling ? 1 : 0,
        saplings: room.cells.filter((c) => c === "t").length,
        ruins: room.cells.filter((c) => c === "r").length,
        positions,
        "lost positions": lost,
        "lost of 100 positions": share,
      },
    };
  },
  same: (data) => sameOf(data as ErasData),
  known(data) {
    const place = parsePlace(data);
    for (const play of (place && playsOf(place)) ?? []) played.add(play);
  },
  effortOf,
});

export const maker = (): Generator => eras(new Set());
