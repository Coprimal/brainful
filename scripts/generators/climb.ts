// Makes levels of Step Up: random ground with its crates, and the flag on the
// cell that is the most work to get to. No cell counts that one comes to without
// one of the crates, so the level is a puzzle from the start; small changes then
// make it harder. What counts in the end is measured on the fewest moves that
// win.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { beside, DIRS, type RoomGame } from "../../src/core/room.ts";
import {
  type ClimbData,
  direct,
  seen,
  solution,
} from "../../src/core/types/climb.ts";
import {
  type Board,
  isSolved,
  parseBoard,
  replay,
  type State,
  startOf,
  step,
} from "../../src/core/types/climb-sim.ts";
import { HINT_BUDGET, positionKey } from "../../src/core/types/climb-solve.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import {
  bestTurn,
  between,
  isLost,
  lostIn,
  type Measured,
  type Range,
  turned,
} from "./room-kit.ts";

/** What the random levels of an aim are like. */
type Shape = {
  side: number;
  crates: number;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A level is made harder up to an effort drawn from these. */
  target: Range;
  moves: Range;
  pushes: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: 4,
    crates: 1,
    plateaus: [2, 5],
    target: [6, 10],
    moves: [4, 8],
    pushes: [1, 1],
  },
  medium: {
    side: 5,
    crates: 2,
    plateaus: [4, 8],
    target: [30, 42],
    moves: [15, 25],
    pushes: [5, 7],
  },
  hard: {
    side: 6,
    crates: 3,
    plateaus: [7, 12],
    target: [62, 85],
    moves: [30, 99],
    pushes: [10, 99],
  },
};

/** A plateau has one of these heights, over a floor of 0. */
const HEIGHTS: readonly number[] = [0, 1, 1, 2, 2, 3, 3];

/**
 * Changes tried for each point of effort that a level has got to, and for sixty
 * more: most levels that get harder slowly never get there.
 */
const PACE = 10;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;
/** How many places for the flag are looked at again with the flag on them. */
const FLAGS = 3;
/** Random maps drawn for a start before the try is given up. */
const STARTS = 10_000;
/** At most this share of the cells are never stood on, whatever one does. */
const DEAD = 1 / 5;

/** The fewest moves, and the fewest pushes on any way of so many moves. */
type Way = { moves: number; pushes: number };

const effortFrom = ({ moves, pushes }: Way, crates: number): number =>
  moves + 2 * pushes + 5 * (crates - 1);

// The tables of `firstWays`. Each call marks its own entries, so nothing stays
// from one level to another. A position is one number: the walker's cell and
// those of the crates, from the lowest to the highest.
const SIZE = 36;
const marks = new Int32Array(SIZE ** 4);
const entries = new Int32Array(SIZE ** 4);
const queue = new Int32Array(HINT_BUDGET);
const movesTo = new Int32Array(HINT_BUDGET);
const pushesTo = new Int32Array(HINT_BUDGET);
let mark = 0;
/** The highest number that fits into `marks`. */
const LAST_MARK = 2 ** 31 - 1;

/** The cell beside each cell for each of DIRS, or -1; kept by size. */
const nears = new Map<number, readonly number[]>();
function nearIn(w: number, h: number): readonly number[] {
  const known = nears.get(w * 8 + h);
  if (known) return known;
  const near = Array.from({ length: w * h }, (_, i) =>
    DIRS.map((dir) => beside({ w, h }, i, dir)),
  ).flat();
  nears.set(w * 8 + h, near);
  return near;
}

/**
 * For each cell the fewest moves that bring the walker there, or null above
 * HINT_BUDGET positions. `isUsed`: 1 for the cells that somebody or a crate ever stands
 * on. The rules are those of `step`, only faster: this is what `harder` does
 * most of the time.
 */
function firstWays({
  w,
  h,
  ground,
  start,
  flag,
  crates,
}: Board): { first: Map<number, Way>; isUsed: Uint8Array } | null {
  const count = crates.length;
  const near = nearIn(w, h);
  const high = new Int8Array(ground);
  /** The crates of the position looked at. */
  const cells = [...crates].sort((a, b) => a - b);
  let size = 0;
  if (mark === LAST_MARK) {
    marks.fill(0);
    mark = 0;
  }
  mark++;
  const add = (at: number, moves: number, pushes: number): boolean => {
    let key = at;
    for (let n = 0; n < count; n++) key = key * SIZE + (cells[n] as number);
    if (marks[key] === mark) {
      const old = entries[key] as number;
      if (movesTo[old] === moves && pushes < (pushesTo[old] as number)) {
        pushesTo[old] = pushes;
      }
      return true;
    }
    if (size === HINT_BUDGET) return false;
    marks[key] = mark;
    entries[key] = size;
    queue[size] = key;
    movesTo[size] = moves;
    pushesTo[size++] = pushes;
    return true;
  };
  add(start, 0, 0);
  const first = new Map<number, Way>();
  const isUsed = new Uint8Array(ground.length);
  const now = new Int32Array(count);
  for (let q = 0; q < size; q++) {
    let rest = queue[q] as number;
    for (let n = count - 1; n >= 0; n--) {
      const cell = rest % SIZE;
      cells[n] = cell;
      now[n] = cell;
      isUsed[cell] = 1;
      high[cell]++;
      rest = (rest - cell) / SIZE;
    }
    const at = rest;
    const [moves, pushes] = [movesTo[q] as number, pushesTo[q] as number];
    const old = first.get(at);
    if (!old) first.set(at, { moves, pushes });
    else if (old.moves === moves && pushes < old.pushes) old.pushes = pushes;
    const from = high[at] as number;
    let isFull = false;
    // Nobody goes on from the flag.
    for (let d = at === flag ? 4 : 0; d < 4 && !isFull; d++) {
      const to = near[at * 4 + d] as number;
      if (to < 0 || (high[to] as number) > from + 1) continue;
      const behind = near[to * 4 + d] as number;
      const isPush =
        high[to] === from + 1 &&
        now.indexOf(to) >= 0 &&
        behind >= 0 &&
        behind !== flag &&
        (high[behind] as number) <= from;
      if (!isPush) {
        isFull = !add(to, moves + 1, pushes);
        continue;
      }
      // The crates stay in order.
      let n = now.indexOf(to);
      for (; n + 1 < count && (now[n + 1] as number) < behind; n++) {
        cells[n] = now[n + 1] as number;
      }
      for (; n > 0 && (now[n - 1] as number) > behind; n--) {
        cells[n] = now[n - 1] as number;
      }
      cells[n] = behind;
      isFull = !add(to, moves + 1, pushes + 1);
      for (let k = 0; k < count; k++) cells[k] = now[k] as number;
    }
    for (let n = 0; n < count; n++) high[now[n] as number]--;
    if (isFull) return null;
  }
  for (const at of first.keys()) isUsed[at] = 1;
  return { first, isUsed };
}

const wayOf = (board: Board): Way | undefined =>
  firstWays(board)?.first.get(board.flag);

/** How hard a level is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const board = parseBoard(data);
  const way = board && wayOf(board);
  if (!way) throw new Error("effortOf: a level without a known way");
  return effortFrom(way, board.crates.length);
}

const lying = (data: ClimbData, turn: Turn): ClimbData =>
  turned(data, ["ground", "items"], turn);

const dataOf = ({ w, h, ground, start, flag, crates }: Board): ClimbData => {
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  const items = ground.map((_, i) =>
    i === start ? "S" : i === flag ? "F" : crates.includes(i) ? "B" : ".",
  );
  return { ground: rows(ground), items: rows(items) };
};

const without = (board: Board, crate: number): Board => ({
  ...board,
  crates: board.crates.filter((cell) => cell !== crate),
});

/**
 * The level with its flag where each crate is needed and the effort is
 * greatest, from `least` to `most`, or null when there is no such place.
 */
function flagged(
  board: Board,
  least: number,
  most: number,
): Measured<Board> | null {
  const room = { ...board, flag: -1 };
  const { crates, start } = room;
  const count = crates.length;
  let rated = [...(firstWays(room)?.first ?? [])]
    .filter(([flag]) => flag !== start && !crates.includes(flag))
    .map(([flag, way]) => ({ flag, effort: effortFrom(way, count) }))
    .filter(({ effort }) => effort >= least && effort <= most);
  for (const crate of crates) {
    if (rated.length === 0) return null;
    const first = firstWays(without(room, crate))?.first;
    rated = first ? rated.filter(({ flag }) => !first.has(flag)) : [];
  }
  rated.sort((a, b) => b.effort - a.effort);
  // No crate goes onto the flag, so the way may be longer there, or closed.
  for (const { flag } of rated.slice(0, FLAGS)) {
    const way = wayOf({ ...room, flag });
    const effort = way ? effortFrom(way, count) : Number.NaN;
    if (effort <= most) return { room: { ...room, flag }, effort };
  }
  return null;
}

/** Random ground with a start and its crates, no flag yet. */
function draw(next: () => number, { side, crates, plateaus }: Shape): Board {
  const ground = new Array<number>(side * side).fill(0);
  for (let n = between(next, plateaus); n > 0; n--) {
    const [w, h] = [between(next, [1, 3]), between(next, [1, 3])];
    const [x, y] = [between(next, [0, side - w]), between(next, [0, side - h])];
    const z = HEIGHTS[between(next, [0, HEIGHTS.length - 1])] ?? 0;
    for (let i = 0; i < w * h; i++) {
      ground[(y + Math.floor(i / w)) * side + x + (i % w)] = z;
    }
  }
  const [start = 0, ...cells] = shuffler(next)([...ground.keys()]);
  return {
    w: side,
    h: side,
    ground,
    start,
    flag: -1,
    crates: cells.slice(0, crates),
  };
}

/** The level with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, board: Board): Board | null {
  const { ground, start, crates } = board;
  const i = between(next, [0, ground.length - 1]);
  if (next() < 0.4) {
    // The start or a crate goes to another cell.
    if (i === start || crates.includes(i)) return null;
    const n = between(next, [0, crates.length]);
    if (n === crates.length) return { ...board, start: i };
    return { ...board, crates: crates.map((c, k) => (k === n ? i : c)) };
  }
  const z = between(next, [0, 3]);
  if (z === ground[i]) return null;
  return { ...board, ground: ground.map((old, k) => (k === i ? z : old)) };
}

const isHidden = (board: Board): boolean => {
  const { ground, start, flag, crates } = board;
  return isLost(board, {
    ground,
    boxes: crates.map((cell) => ({ cell, z: ground[cell] ?? 0 })),
    pieces: [start, flag],
    parts: [...crates.keys()],
  });
};

/** The level made harder up to `target`, or as far as it goes, not above `most`. */
function harder(
  next: () => number,
  from: Measured<Board>,
  [enough, target]: Range,
  most: number,
): Measured<Board> {
  let [now, best] = [from, from];
  for (let n = 0; n < PACE * (best.effort + 60) && best.effort < target; n++) {
    let tried: Board | null = now.room;
    for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
      tried = changed(next, tried);
    }
    // A step down is taken too, the smaller the more often: the way up from
    // most levels leads through an easier one.
    const least = Math.ceil(now.effort + WARMTH * Math.log(next()));
    const found = tried && flagged(tried, least, most);
    if (!found || found.effort < least) continue;
    now = found;
    if (now.effort <= best.effort || isHidden(now.room)) continue;
    // Slow, so it is asked only of a level that could be the last one.
    if (now.effort < enough || seen(dataOf(now.room)) !== "never") best = now;
  }
  return best;
}

/** The level as a game of the room kit. */
const gameOf = (board: Board): RoomGame<State> => ({
  start: startOf(board),
  key: (state) => positionKey(board, state),
  moves: (state) =>
    DIRS.flatMap((dir) => {
      const r = step(board, state, dir);
      if ("reason" in r) return [];
      return [{ letter: dir, state: r.state, isUse: r.kind === "push" }];
    }),
  isWon: (state) => isSolved(board, state),
});

/** Whether the shown way pushes every crate: one that stays is only ground. */
function movesAll(board: Board, moves: string): boolean {
  const last = replay(board, moves).states.at(-1);
  return board.crates.every((cell, i) => last?.crates[i]?.cell !== cell);
}

function turnMove(move: string, turn: Turn): string {
  let to = move;
  if (turn & 1) to = { U: "L", L: "U", D: "R", R: "D" }[to] ?? to;
  if (turn & 2) to = { L: "R", R: "L" }[to] ?? to;
  if (turn & 4) to = { U: "D", D: "U" }[to] ?? to;
  return to;
}

/**
 * What one sees of a level's play: the start, the crates, the flag and the shown
 * way, the least text over the 8 turns. On other ground it is no new puzzle.
 * Which of the fewest moves are shown hangs on how the level lies, so there is
 * one text for each way that some turn of it shows. `known`: that of turn 0.
 */
const playsOf = (
  data: ClimbData,
  known = solution(data)?.moves ?? "",
): Set<string> =>
  new Set(
    TURNS.map((shown) => {
      const from = lying(data, shown);
      const moves = [...(shown === 0 ? known : (solution(from)?.moves ?? ""))];
      const texts = TURNS.map((turn) => {
        const way = moves.map((move) => turnMove(move, turn)).join("");
        return `${lying(from, turn).items.join("/")} ${way}`;
      });
      return texts.sort()[0] ?? "";
    }),
  );

/** Whether nobody and no crate ever stands on some line along the edge. */
function hasDeadLine({ w, h }: Board, isUsed: Uint8Array): boolean {
  const has = (isOn: (i: number) => boolean) =>
    isUsed.some((is, i) => is === 1 && isOn(i));
  return !(
    has((i) => i < w) &&
    has((i) => i >= w * (h - 1)) &&
    has((i) => i % w === 0) &&
    has((i) => i % w === w - 1)
  );
}

const isIn = (n: number, [least, most]: Range) => n >= least && n <= most;

/** `played`: the levels given out and known so far, as `playsOf` says them. */
const climb = (played: Set<string>): Generator => ({
  make(next, aim) {
    const shape = SHAPES[aim];
    const target = between(next, shape.target);
    const most = aim === "hard" ? Number.POSITIVE_INFINITY : target;
    let from: Measured<Board> | null = null;
    for (let n = 0; n < STARTS && !from; n++) {
      from = flagged(draw(next, shape), 0, most);
    }
    if (!from) return { no: "no draw" };
    const { room, effort } = harder(
      next,
      from,
      [shape.target[0], target],
      most,
    );
    const ways = firstWays(room);
    const way = ways?.first.get(room.flag);
    if (
      !way ||
      !isIn(way.moves, shape.moves) ||
      !isIn(way.pushes, shape.pushes)
    ) {
      return { no: "off the size table" };
    }
    const counts = lostIn(gameOf(room));
    const isUsed = ways?.isUsed;
    if (!counts || !isUsed) return { no: "too large" };
    if (aim === "easy" && counts.lost > 0) return { no: "dead end" };
    const dead = isUsed.filter((is) => is === 0).length;
    if (dead > DEAD * isUsed.length) return { no: "dead cells" };
    if (hasDeadLine(room, isUsed)) return { no: "dead line" };
    const best = bestTurn(dataOf(room), {
      turned: lying,
      isLost: (data) => isHidden(parseBoard(data) ?? room),
      solve: (data) => ({ data }),
      seen,
    });
    if (!best || (aim === "easy" && !best.isHome)) return { no: "hidden" };
    if (direct(best.data) !== (aim === "easy")) return { no: "not direct" };
    const moves = solution(best.data)?.moves ?? "";
    if (!movesAll(parseBoard(best.data) ?? room, moves)) {
      return { no: "crate stays" };
    }
    const plays = playsOf(best.data, moves);
    for (const play of plays) {
      if (played.has(play)) return { no: "twin by play" };
    }
    if (moves.length !== way.moves) {
      throw new Error("climb: firstWays and solution do not agree");
    }
    for (const play of plays) played.add(play);
    return {
      data: best.data,
      effort,
      facts: {
        size: room.w,
        crates: room.crates.length,
        moves: way.moves,
        pushes: way.pushes,
        "cells never stood on": dead,
        positions: counts.positions,
        "lost positions": counts.lost,
        "lost in a hundred": Math.round((100 * counts.lost) / counts.positions),
      },
    };
  },
  known(data) {
    for (const play of playsOf(data as ClimbData)) played.add(play);
  },
  same(data) {
    const board = parseBoard(data);
    const isUsed = board && firstWays(board)?.isUsed;
    // Where nobody ever comes, no height counts.
    const plain =
      board && isUsed
        ? {
            ...(data as ClimbData),
            ground: (data as ClimbData).ground.map((row, y) =>
              [...row]
                .map((z, x) => (isUsed[y * board.w + x] ? z : "#"))
                .join(""),
            ),
          }
        : (data as ClimbData);
    const texts = TURNS.map((turn) => canonical(lying(plain, turn)));
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  effortOf,
});

export const maker = (): Generator => climb(new Set());
