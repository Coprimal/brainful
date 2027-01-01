// Makes boards of Trading Places: a random outline and random pieces, all their
// arrangements searched from a random goal, and a start at the wanted number of
// moves from it.
import { canonical } from "../../src/core/canonical.ts";
import { random } from "../../src/core/economy/daily.ts";
import type { Ranked } from "../../src/core/level.ts";
import type { SwapData } from "../../src/core/types/swap.ts";
import {
  after,
  type Board,
  boardOf,
  type State,
  waysOn,
} from "../../src/core/types/swap-sim.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  cells: Range;
  /** The fewest moves to the goal. */
  moves: Range;
  /** Moves that a walk at random takes to the goal, as a mean. */
  walked: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { cells: [3, 5], moves: [3, 6], walked: [0, 100] },
  medium: { cells: [5, 7], moves: [7, 10], walked: [0, 10_000] },
  hard: { cells: [8, 10], moves: [11, 18], walked: [300, 10_000] },
};

/** The efforts of each aim, set around the hand-made levels. */
const EFFORTS: Readonly<Record<Ranked, Range>> = {
  easy: [0, 761],
  medium: [770, 1_290],
  hard: [1_300, 9_999],
};
/** The sides of the square an outline grows in. */
const SIDE = 5;
/** The pieces that can move at the start of a medium board. */
const MEDIUM_PIECES: Range = [2, 3];
/** On a medium board, the share of the moves that lead no closer. */
const MEDIUM_AWAY = 0.5;

/** The walks at random, and the most moves of one. */
const WALKS = 20;
const LONGEST_WALK = 10_000;

/** Every arrangement that can reach the goal, and the moves between them. */
type Graph = {
  states: State[];
  at: ReadonlyMap<State, number>;
  /** Moves from each arrangement: the arrangements they lead to. */
  next: number[][];
  /** The fewest moves to the goal. */
  far: number[];
};

function graphOf(b: Board): Graph {
  const states = [b.goal];
  const at = new Map([[b.goal, 0]]);
  const next: number[][] = [];
  const far = [0];
  for (let i = 0; i < states.length; i++) {
    next.push(
      waysOn(b, states[i]).map((move) => {
        const state = after(states[i], move);
        let to = at.get(state);
        if (to === undefined) {
          to = states.push(state) - 1;
          at.set(state, to);
          far.push(far[i] + 1);
        }
        return to;
      }),
    );
  }
  return { states, at, next, far };
}

/** The moves a walker takes from `from` to the goal, as a mean over walks
 * drawn by a dice seeded with the board. */
function walked(g: Graph, from: number, seed: string): number {
  const next = random(seed);
  let sum = 0;
  for (let n = 0; n < WALKS; n++) {
    let moves = 0;
    for (let at = from; at !== 0 && moves < LONGEST_WALK; moves++) {
      at = g.next[at][Math.floor(next() * g.next[at].length)];
    }
    sum += moves;
  }
  return sum / WALKS;
}

type Study = {
  moves: number;
  walked: number;
  /** Pieces that can move at the start. */
  pieces: number;
  /** Of the moves on a shortest way, the share that lead no closer. */
  away: number;
};

function study(data: SwapData): Study | null {
  const b = boardOf(data);
  const g = graphOf(b);
  const from = g.at.get(b.start);
  if (from === undefined) return null;
  let at = from;
  let away = 0;
  while (at !== 0) {
    const closer = g.next[at].filter((to) => g.far[to] < g.far[at]);
    away += 1 - closer.length / g.next[at].length;
    at = closer[0];
  }
  return {
    moves: g.far[from],
    walked: walked(g, from, canonical(data)),
    pieces: new Set(waysOn(b, b.start).map((move) => move.from)).size,
    away: away / g.far[from],
  };
}

const scoreOf = ({ moves, walked }: Study): number =>
  Math.round(100 * moves + 100 * Math.log10(walked));

function effortOf(data: unknown): number {
  const found = study(data as SwapData);
  if (!found) throw new Error("effortOf: a board without a way to its goal");
  return scoreOf(found);
}

/** The board without its closed lines on the edges. */
function trimmed(rows: readonly string[]): string[] {
  const open = (line: string) => /[ab.]/.test(line);
  const end = rows.length - [...rows].reverse().findIndex(open);
  const kept = rows.slice(rows.findIndex(open), end);
  const columns = [...(kept[0] ?? "")].map((_, x) =>
    open(kept.map((row) => row[x]).join("")),
  );
  const [from, to] = [columns.indexOf(true), columns.lastIndexOf(true) + 1];
  return kept.map((row) => row.slice(from, to));
}

/** The rows with every cell closed that no move of the outline touches. */
function used(rows: readonly string[], b: Board): string[] {
  const touched = new Set(
    b.steps.flatMap(({ from, to, over }) => [from, to, over]),
  );
  return rows.map((row, y) =>
    [...row].map((c, x) => (touched.has(y * b.w + x) ? c : "#")).join(""),
  );
}

const flipped = (rows: readonly string[]) =>
  rows.map((row) => row.replace(/[ab]/g, (c) => (c === "a" ? "b" : "a")));

/** The least text over the turns, the two kinds swapped and start and goal
 * swapped. */
function same(data: unknown): string {
  const level = data as SwapData;
  const b = boardOf(level);
  const maps = [level.rows, level.goal].map((rows) => trimmed(used(rows, b)));
  const texts = [maps, [maps[1], maps[0]]].flatMap((pair) =>
    [pair, pair.map(flipped)].flatMap((variant) =>
      TURNS.map((turn) =>
        variant.map((rows) => turnRows(rows, turn).join("/")).join(" "),
      ),
    ),
  );
  return texts.sort()[0];
}

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** A random outline of `cells` cells that hang together. */
function outline(next: () => number, cells: number): boolean[][] {
  const open = Array.from({ length: SIDE }, () => Array(SIDE).fill(false));
  open[Math.floor(SIDE / 2)][Math.floor(SIDE / 2)] = true;
  for (let n = 1; n < cells; n++) {
    const edge = open.flatMap((row, y) =>
      row.flatMap((taken, x) =>
        !taken &&
        [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ].some(([nx, ny]) => open[ny]?.[nx])
          ? [[x, y]]
          : [],
      ),
    );
    const [x, y] = pick(next, edge);
    open[y][x] = true;
  }
  return open;
}

/** The outline with a random arrangement of one or two gaps and both kinds. */
function goalOf(next: () => number, cells: number): string[] {
  const open = outline(next, cells);
  const gaps = cells < 5 ? 1 : between(next, [1, 2]);
  const first = between(next, [1, cells - gaps - 1]);
  const pieces = shuffler(next)([
    ...".".repeat(gaps),
    ..."a".repeat(first),
    ..."b".repeat(cells - gaps - first),
  ]);
  let i = 0;
  return trimmed(
    open.map((row) => row.map((on) => (on ? pieces[i++] : "#")).join("")),
  );
}

/** The state of a board as the rows that it is drawn in. */
const rowsOf = (state: State, w: number): string[] =>
  Array.from({ length: state.length / w }, (_, y) =>
    state.slice(y * w, (y + 1) * w),
  );

const swap: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const goal = goalOf(next, between(next, shape.cells));
    const b = boardOf({ rows: goal, goal });
    const g = graphOf(b);
    // Each number of moves as often as the others, as far as they are there.
    const wanted = between(next, shape.moves);
    const starts = g.states.filter((_, i) => g.far[i] === wanted);
    if (starts.length === 0) return { no: "no start that far" };
    const data = { rows: rowsOf(pick(next, starts), b.w), goal };
    const found = study(data);
    if (!found) return { no: "no way" };
    if (found.walked < shape.walked[0] || found.walked > shape.walked[1]) {
      return { no: "a walk at random off the aim" };
    }
    const [one, many] = MEDIUM_PIECES;
    if (aim === "medium" && (found.pieces < one || found.pieces > many)) {
      return { no: "pieces to move off the aim" };
    }
    if (aim === "medium" && found.away < MEDIUM_AWAY) {
      return { no: "few moves lead away" };
    }
    const effort = scoreOf(found);
    const [least, most] = EFFORTS[aim];
    if (effort < least || effort > most) return { no: "effort off the aim" };
    return {
      data,
      effort,
      facts: {
        cells: data.rows.join("").replaceAll("#", "").length,
        moves: found.moves,
        "moves of a walk at random": Math.round(found.walked),
        "pieces that can go at the start": found.pieces,
        "moves that lead away, percent": Math.round(100 * found.away),
      },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...swap });
