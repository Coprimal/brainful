// Makes mazes by letting a tree grow over the cells, so that there is one way
// between any two; how winding it grows differs by aim. The wrong ways off the
// way through say how hard a maze is.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type LabyrinthData } from "../../src/core/types/labyrinth.ts";
import { boardOf, type Gap } from "../../src/core/types/labyrinth-sim.ts";
import { wayOut, wrongWays } from "../../src/core/types/labyrinth-solve.ts";
import { TURNS, type Turn, turnCell, turnEdge } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the mazes of an aim are like. */
type Shape = {
  side: number;
  /** How often the tree goes on from its newest cell: the more, the longer
   * its branches. */
  winding: Range;
  steps: number;
  /** Wrong ways that go deeper than a glance sees. */
  deep: Range;
  deepest: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: 6,
    winding: [0, 0.5],
    steps: 10,
    deep: [0, 0],
    deepest: [0, 3],
  },
  medium: {
    side: 9,
    winding: [0, 0.8],
    steps: 12,
    deep: [2, 3],
    deepest: [6, 12],
  },
  hard: {
    side: 16,
    winding: [0.8, 1],
    steps: 60,
    deep: [4, Number.POSITIVE_INFINITY],
    deepest: [30, Number.POSITIVE_INFINITY],
  },
};

/** The efforts of each aim, set around the hand-made levels. */
const EFFORTS: Readonly<Record<Ranked, Range>> = {
  easy: [0, 60],
  medium: [70, 200],
  hard: [300, 9_999],
};

/** No wrong way of an easy maze is deeper than this (`direct`). */
const GLANCE = 3;
const PER_DEEP = 20;
const PER_DEEPEST = 5;

type Study = { steps: number; deep: number; deepest: number };

function study(data: LabyrinthData): Study {
  const b = boardOf(data);
  if (!b) throw new Error("effortOf: not a maze");
  const wrong = wrongWays(b);
  return {
    steps: wayOut(b).length,
    deep: wrong.filter((deep) => deep > GLANCE).length,
    deepest: Math.max(0, ...wrong),
  };
}

const scoreOf = ({ steps, deep, deepest }: Study): number =>
  steps + PER_DEEP * deep + PER_DEEPEST * deepest;

const effortOf = (data: unknown): number =>
  scoreOf(study(data as LabyrinthData));

const SIDES = { T: [0, -1], R: [1, 0], B: [0, 1], L: [-1, 0] } as const;

/** The name of a gap after the turn. */
function turnGap(gap: Gap, w: number, h: number, turn: Turn): string {
  const [dx, dy] = SIDES[gap.side];
  const cell = { x: (gap.cell % w) + 1, y: Math.floor(gap.cell / w) + 1 };
  // The cell behind the gap and the one before it, on a board with a rim.
  const at = turnCell(cell, w + 2, h + 2, turn);
  const out = turnCell({ x: cell.x + dx, y: cell.y + dy }, w + 2, h + 2, turn);
  const side = (Object.keys(SIDES) as Gap["side"][]).find(
    (s) => SIDES[s][0] === out.x - at.x && SIDES[s][1] === out.y - at.y,
  ) as Gap["side"];
  return `${side}${(side === "T" || side === "B" ? at.x : at.y) - 1}`;
}

/** The walls and the two gaps after the turn, the gaps in one order. */
function turned(data: LabyrinthData, turn: Turn): string {
  const b = boardOf(data);
  if (!b) throw new Error("same: not a maze");
  const [W, H] = turn & 1 ? [b.h, b.w] : [b.w, b.h];
  const digits = Array<number>(W * H).fill(0);
  b.right.forEach((_, i) => {
    for (const side of ["r", "d"] as const) {
      if (!(side === "r" ? b.right : b.below)[i]) continue;
      const edge = { x: i % b.w, y: Math.floor(i / b.w), side };
      const to = turnEdge(edge, b.w, b.h, turn).edge;
      digits[to.y * W + to.x] += to.side === "r" ? 1 : 2;
    }
  });
  const gaps = [b.in, b.out].map((gap) => turnGap(gap, b.w, b.h, turn)).sort();
  return `${W} ${digits.join("")} ${gaps.join(" ")}`;
}

/** The least text over the 8 turns, the entrance and the exit swapped too. */
const same = (data: unknown): string =>
  TURNS.map((turn) => turned(data as LabyrinthData, turn)).sort()[0];

/** A maze of side x side cells in which there is one way between any two. */
function grown(next: () => number, side: number, winding: number): string[] {
  const walls = Array<number>(side * side).fill(3);
  const seen = new Set([Math.floor(next() * side * side)]);
  const active = [...seen];
  while (active.length > 0) {
    const at =
      next() < winding ? active.length - 1 : Math.floor(next() * active.length);
    const i = active[at];
    const free = [
      i % side > 0 ? i - 1 : -1,
      i % side < side - 1 ? i + 1 : -1,
      i - side,
      i + side,
    ].filter((to) => to >= 0 && to < side * side && !seen.has(to));
    if (free.length === 0) {
      active.splice(at, 1);
      continue;
    }
    const to = free[Math.floor(next() * free.length)];
    seen.add(to);
    active.push(to);
    // The wall between them is written at the left or the upper one.
    walls[Math.min(i, to)] -= Math.abs(to - i) === 1 ? 1 : 2;
  }
  // The frame is always there and not written.
  return Array.from({ length: side }, (_, y) =>
    Array.from({ length: side }, (_, x) => {
      const wall = walls[y * side + x];
      return (x === side - 1 ? wall & 2 : wall) & (y === side - 1 ? 1 : 3);
    }).join(""),
  );
}

const between = (next: () => number, [least, most]: Range): number =>
  least + next() * (most - least);

const within = (n: number, [least, most]: Range) => n >= least && n <= most;

const labyrinth: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const rows = grown(next, shape.side, between(next, shape.winding));
    const [from, to] = next() < 0.5 ? ["T", "B"] : ["L", "R"];
    const gap = (side: string) => `${side}${Math.floor(next() * shape.side)}`;
    const data = { rows, in: gap(from), out: gap(to) };
    const found = study(data);
    if (direct(data) !== (aim === "easy")) {
      return { no: aim === "easy" ? "a wrong way goes deep" : "easy" };
    }
    if (found.steps < shape.steps) return { no: "the way is short" };
    if (!within(found.deep, shape.deep)) return { no: "deep wrong ways off" };
    if (!within(found.deepest, shape.deepest)) {
      return { no: "the deepest wrong way off" };
    }
    const effort = scoreOf(found);
    if (!within(effort, EFFORTS[aim])) return { no: "effort off the aim" };
    return {
      data,
      effort,
      facts: {
        side: shape.side,
        steps: found.steps,
        "wrong ways of 4 cells and more": found.deep,
        "deepest wrong way": found.deepest,
      },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...labyrinth });
