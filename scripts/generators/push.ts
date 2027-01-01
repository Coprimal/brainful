// Makes boards of Crates backwards: the crates stand on their spots and are
// pulled away at random, so each board can be solved. How hard it is comes from
// the way with the fewest pushes; hard boards are then changed bit by bit.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  type Board,
  beside,
  type Dir,
  type PushData,
  parseBoard,
  startOf,
  step,
} from "../../src/core/types/push-sim.ts";
import {
  goesStraightHome,
  positionsOf,
  SOLVE_BUDGET,
  solve,
  stepsHome,
} from "../../src/core/types/push-solve.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, improve, type Range } from "./room-kit.ts";

type Shape = {
  sizes: readonly (readonly [w: number, h: number])[];
  crates: Range;
  walls: Range;
  /** Pulls away from the spots. */
  pulls: Range;
  effort: Range;
  /** Tries to make it harder. */
  changes: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    sizes: [[4, 4]],
    crates: [2, 2],
    walls: [0, 0],
    pulls: [3, 12],
    effort: [40, 100],
    changes: 0,
  },
  medium: {
    sizes: [
      [5, 5],
      [6, 5],
    ],
    crates: [2, 3],
    walls: [2, 5],
    pulls: [10, 40],
    effort: [140, 320],
    changes: 0,
  },
  hard: {
    sizes: [
      [6, 5],
      [6, 6],
    ],
    crates: [3, 4],
    walls: [5, 10],
    pulls: [30, 80],
    effort: [350, 9_999],
    changes: 60,
  },
};

const BACK: Readonly<Record<Dir, Dir>> = { U: "D", D: "U", L: "R", R: "L" };
const DIRS = Object.keys(BACK) as Dir[];

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** The cells one can walk to from `at` between the crates. */
function areaOf(board: Board, at: number, crates: readonly number[]) {
  const area = new Set([at]);
  for (const from of area)
    for (const dir of DIRS) {
      const to = beside(board, from, dir);
      if (to >= 0 && !crates.includes(to)) area.add(to);
    }
  return area;
}

const rowsOf = (cells: readonly string[], w: number): string[] =>
  Array.from({ length: cells.length / w }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  );

/** The board's map with the player and the crates on these cells. */
function mapOf(board: Board, at: number, crates: readonly number[]): PushData {
  const cells = board.walls.map((wall, i) => {
    if (wall) return "#";
    if (crates.includes(i)) return board.spots[i] ? "*" : "B";
    if (i === at) return board.spots[i] ? "+" : "@";
    return board.spots[i] ? "." : " ";
  });
  return { rows: rowsOf(cells, board.w) };
}

/** A board from crates pulled away from their spots. */
function drawn(next: () => number, shape: Shape): PushData {
  const [w, h] = pick(next, shape.sizes);
  const cells = shuffler(next)(Array.from({ length: w * h }, (_, i) => i));
  const taken = (count: number) => cells.splice(0, count);
  const walls = taken(between(next, shape.walls));
  const spots = taken(between(next, shape.crates));
  const board: Board = {
    w,
    h,
    walls: Array.from({ length: w * h }, (_, i) => walls.includes(i)),
    spots: Array.from({ length: w * h }, (_, i) => spots.includes(i)),
    start: cells[0],
    crates: spots,
  };
  let at = board.start;
  let crates = spots;
  for (let n = between(next, shape.pulls); n > 0; n--) {
    const area = areaOf(board, at, crates);
    const pulls = crates.flatMap((crate, k) =>
      DIRS.flatMap((dir) => {
        const to = beside(board, crate, dir);
        const stand = to < 0 ? -1 : beside(board, to, dir);
        return area.has(to) && area.has(stand) ? [{ k, to, stand }] : [];
      }),
    );
    if (pulls.length === 0) break;
    const { k, to, stand } = pick(next, pulls);
    crates = crates.map((crate, i) => (i === k ? to : crate));
    at = stand;
  }
  return mapOf(board, pick(next, [...areaOf(board, at, crates)]), crates);
}

/** What the way with the fewest pushes is like; null without one. */
function wayOf(data: PushData) {
  const board = parseBoard(data);
  const solved = board && solve(board, startOf(board), SOLVE_BUDGET);
  if (!board || solved?.kind !== "found") return null;
  let state = startOf(board);
  /** The crate of each push. */
  const pushed: number[] = [];
  let away = 0;
  for (const dir of solved.moves as Iterable<Dir>) {
    const r = step(board, state, dir);
    if ("reason" in r) return null;
    const k = state.crates.indexOf(r.pushed);
    if (k >= 0) {
      pushed.push(k);
      const steps = stepsHome(board, r.state.crates);
      if (steps > stepsHome(board, state.crates)) away++;
    }
    state = r.state;
  }
  const turns = pushed.filter((k, i) => k !== pushed[i - 1]).length;
  return {
    moves: solved.moves.length,
    pushes: pushed.length,
    "pushes away from the spots": away,
    "crates taken again": turns - new Set(pushed).size,
    crates: board.crates.length,
  };
}

/** The effort of a board; null without a way. */
function measured(data: PushData): number | null {
  const way = wayOf(data);
  return (
    way &&
    way.moves +
      10 * way.pushes +
      40 * way["crates taken again"] +
      30 * Math.max(0, way.crates - 2)
  );
}

/** The map with one of its things moved to some floor. */
function changed(next: () => number, { rows }: PushData): PushData | null {
  const cells = [...rows.join("")];
  const indexes = [...cells.keys()];
  const from = pick(
    next,
    indexes.filter((i) => cells[i] !== " "),
  );
  const floor = indexes.filter((i) => cells[i] === " ");
  if (floor.length === 0) return null;
  const to = pick(next, floor);
  [cells[from], cells[to]] = [cells[to], cells[from]];
  return { rows: rowsOf(cells, rows[0].length) };
}

/** Whether nothing of the map is left over: no wall for a border, no closed
 * room, and no crate that is home from the start. */
function isWhole({ rows }: PushData): boolean {
  const board = parseBoard({ rows });
  if (!board || board.crates.some((crate) => board.spots[crate])) return false;
  const lines = [rows, turnRows(rows, 1)].flatMap((l) => [
    l[0],
    ...l.slice(-1),
  ]);
  const floor = board.walls.filter((wall) => !wall).length;
  return (
    !lines.some((line) => /^#*$/.test(line)) &&
    areaOf(board, board.start, []).size === floor
  );
}

/** Without the border lines that hold nothing but walls. */
function cut(rows: readonly string[]): string[] {
  let kept = [...rows];
  for (let side = 0; side < 4; side++) {
    while (/^#*$/.test(kept[0])) kept = kept.slice(1);
    kept = turnRows(kept, 3); // a quarter turn: each side is the top once
  }
  return kept;
}

/** The least text over the turns of the board. */
function same(data: unknown): string {
  const rows = cut((data as PushData).rows);
  return TURNS.map((turn) => canonical(turnRows(rows, turn))).sort((a, b) =>
    a < b ? -1 : 1,
  )[0];
}

const withinHints = (data: PushData): number | null => {
  const board = parseBoard(data);
  return board && positionsOf(board);
};

export const maker = (): Generator => ({
  make(next, aim) {
    const shape = SHAPES[aim];
    let data = drawn(next, shape);
    if (!isWhole(data)) return { no: "something left over" };
    const first = measured(data);
    if (first === null) return { no: "no way" };
    if (shape.changes > 0) {
      data = improve(
        next,
        { room: data, effort: first },
        {
          steps: shape.changes,
          target: shape.effort[1],
          change: changed,
          measure: (room) => {
            const effort = isWhole(room) ? measured(room) : null;
            return effort === null ? null : { room, effort };
          },
          isFair: (room) => withinHints(room) !== null,
        },
      );
    }
    const effort = measured(data);
    const way = wayOf(data);
    if (effort === null || way === null) return { no: "no way" };
    const [least, most] = shape.effort;
    if (effort < least || effort > most)
      return { no: "the effort of another band" };
    const board = parseBoard(data);
    if (!board || goesStraightHome(board) !== (aim === "easy"))
      return { no: aim === "easy" ? "not straight home" : "straight home" };
    if (aim === "hard" && way["pushes away from the spots"] === 0)
      return { no: "never away from the spots" };
    const positions = withinHints(data);
    if (positions === null) return { no: "too many positions" };
    return {
      data,
      effort,
      facts: {
        columns: data.rows[0].length,
        rows: data.rows.length,
        ...way,
        walls: data.rows.join("").replace(/[^#]/g, "").length,
        positions,
      },
    };
  },
  same,
  effortOf: (data) => measured(data as PushData) ?? 0,
});
