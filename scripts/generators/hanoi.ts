// Makes Towers of Hanoi from all pairs of arrangements by their distance: a
// number of moves is drawn, then a start, then a goal that far from it.
import type { Ranked } from "../../src/core/level.ts";
import type { HanoiData } from "../../src/core/types/hanoi.ts";
import {
  after,
  canMove,
  PEGS,
  type State,
  shortest,
  waysOn,
} from "../../src/core/types/hanoi-sim.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = { discs: Range; moves: Range };

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { discs: [3, 4], moves: [2, 5] },
  medium: { discs: [3, 4], moves: [7, 11] },
  // Longer ways are kept for a band above hard.
  hard: { discs: [5, 6], moves: [15, 31] },
};

const PER_MOVE = 100;
const PER_DISC = 50;

const scoreOf = ({ start, goal }: HanoiData): number =>
  PER_MOVE * shortest(start, goal).length + PER_DISC * start.length;

const effortOf = (data: unknown): number => scoreOf(data as HanoiData);

const RENAMES = ["012", "021", "102", "120", "201", "210"];

/** The least text over the names of the pegs, with start and goal swapped. */
function same(data: unknown): string {
  const { start, goal } = data as HanoiData;
  return RENAMES.flatMap((names) => {
    const [from, to] = [start, goal].map((s) =>
      [...s].map((peg) => names[Number(peg)]).join(""),
    );
    return [`${from} ${to}`, `${to} ${from}`];
  }).sort()[0];
}

/** Every arrangement of `discs` discs by its distance from `start`. */
function distances(start: State): Map<State, number> {
  const far = new Map([[start, 0]]);
  for (const [s, moves] of far) {
    for (const move of waysOn(s)) {
      const to = after(s, move);
      if (!far.has(to)) far.set(to, moves + 1);
    }
  }
  return far;
}

/** Whether the largest disc that is out of place can go there at once. */
function opens(start: State, goal: State): boolean {
  for (let disc = start.length - 1; disc >= 0; disc--) {
    if (start[disc] === goal[disc]) continue;
    const move = [Number(start[disc]), Number(goal[disc])] as const;
    return canMove(start, move) && after(start, move)[disc] === goal[disc];
  }
  return true;
}

const spread = (s: State) => new Set(s).size === PEGS;

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

const hanoi: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const discs = between(next, shape.discs);
    const moves = between(next, shape.moves);
    const start = Array.from({ length: discs }, () =>
      Math.floor(next() * PEGS),
    ).join("");
    let goals = [...distances(start)].filter(([, far]) => far === moves);
    if (aim === "easy") {
      goals = goals.filter(([goal]) => opens(start, goal));
    } else {
      // A largest disc that stays put is only a base under a smaller puzzle.
      goals = goals.filter(([goal]) => goal.at(-1) !== start.at(-1));
    }
    if (aim === "hard") {
      goals = goals.filter(([goal]) => spread(start) || spread(goal));
    }
    if (goals.length === 0) return { no: "no goal that far" };
    const [goal] = goals[Math.floor(next() * goals.length)];
    const data = { start, goal };
    return {
      data,
      effort: scoreOf(data),
      facts: { discs, moves },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...hanoi });
