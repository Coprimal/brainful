// Makes boards of Shifting Rows: a random goal, and a start at the wanted number
// of pushes from it, found by searching every arrangement from the goal.
import type { Ranked } from "../../src/core/level.ts";
import type { Move, PictureData, State } from "../../src/core/picture.ts";
import { direct } from "../../src/core/types/shift.ts";
import { boardOf } from "../../src/core/types/shift-sim.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  /** The side of the square and its number of colors. */
  kinds: readonly (readonly [side: number, colors: number])[];
  pushes: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    kinds: [
      [3, 2],
      [3, 3],
    ],
    pushes: [1, 2],
  },
  medium: {
    kinds: [
      [3, 2],
      [3, 3],
      [4, 2],
    ],
    pushes: [2, 3],
  },
  // Longer ways are kept for a band above hard.
  hard: { kinds: [[3, 3]], pushes: [4, 6] },
};

/** The efforts of each aim, set around the hand-made levels. */
const EFFORTS: Readonly<Record<Ranked, Range>> = {
  easy: [0, 750],
  medium: [760, 1_300],
  hard: [1_350, 9_999],
};

const PER_PUSH = 300;
const PER_FLAT = 100;
const PER_COLOR = 50;

let last: { goal: State; far: Map<State, number> } | undefined;

/** Every arrangement's fewest pushes to the goal; a goal asked for twice in a
 * row is searched once. */
function search(data: PictureData) {
  const b = boardOf(data);
  if (last?.goal === b.goal) return { b, far: last.far };
  const far = new Map<State, number>([[b.goal, 0]]);
  for (const [s, moves] of far) {
    for (const move of b.moves) {
      // Every push can be taken back, so this is the way to the goal too.
      const to = b.after(s, move);
      if (!far.has(to)) far.set(to, moves + 1);
    }
  }
  last = { goal: b.goal, far };
  return { b, far };
}

type Study = {
  pushes: number;
  /** Of a shortest way, the pushes that put no more cells right: the fewest
   * of any such way. */
  flat: number;
  /** The shortest ways. */
  ways: Move[][];
};

function study(data: PictureData): Study {
  const { b, far } = search(data);
  const right = (s: State) => [...s].filter((c, i) => c === b.goal[i]).length;
  const ways: Move[][] = [];
  let flat = Number.POSITIVE_INFINITY;
  const go = (s: State, way: Move[], soFar: number) => {
    if (s === b.goal) {
      ways.push(way);
      flat = Math.min(flat, soFar);
      return;
    }
    for (const move of b.moves) {
      const to = b.after(s, move);
      if (far.get(to) !== (far.get(s) as number) - 1) continue;
      go(to, [...way, move], soFar + (right(to) > right(s) ? 0 : 1));
    }
  };
  go(b.start, [], 0);
  return { pushes: far.get(b.start) as number, flat, ways };
}

const colorsOf = (data: PictureData) => new Set(data.rows.join("")).size;

const scoreOf = (data: PictureData, { pushes, flat }: Study): number =>
  PER_PUSH * pushes + PER_FLAT * flat + PER_COLOR * colorsOf(data);

const effortOf = (data: unknown): number =>
  scoreOf(data as PictureData, study(data as PictureData));

/** The least text over the 8 turns, the colors renamed as they come. */
function same(data: unknown): string {
  const { rows, goal } = data as PictureData;
  return TURNS.map((turn) => {
    const text = [turnRows(goal, turn), turnRows(rows, turn)]
      .map((map) => map.join("/"))
      .join(" ");
    const names = new Map<string, string>();
    return text.replace(/[a-z]/g, (c) => {
      if (!names.has(c)) names.set(c, "abc"[names.size]);
      return names.get(c) as string;
    });
  }).sort()[0];
}

const kindOf = (move: Move) => move[0];

/** Whether the pushes of a way of two can be made in either order. */
const eitherOrder = ([first, second]: Move[]) =>
  kindOf(first) === kindOf(second) && first[1] !== second[1];

/** Why the ways do not fit the aim's words in the size table, or null. */
function offAim(data: PictureData, found: Study, aim: Ranked): string | null {
  const { pushes, flat, ways } = found;
  if (aim === "easy") {
    if (!direct(data)) return "not easy";
    return pushes === 1 || ways.some(eitherOrder)
      ? null
      : "the pushes get in each other's way";
  }
  if (aim === "medium") {
    // A row and a column cross on every way.
    if (!ways.every((way) => new Set(way.map(kindOf)).size === 2)) {
      return "no row crosses a column";
    }
    const b = boardOf(data);
    const solves = (way: Move[]) =>
      way.reduce((s, move) => b.after(s, move), b.start) === b.goal;
    return pushes === 2 && ways.some((way) => solves([way[1], way[0]]))
      ? "either order works"
      : null;
  }
  return flat === 0 ? "every good push puts more right" : null;
}

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

const rowsOf = (state: State, n: number): string[] =>
  Array.from({ length: n }, (_, y) => state.slice(y * n, (y + 1) * n));

/** A random picture: three of each of three colors, else two colors with at
 * least a third of the cells each. */
function goalOf(next: () => number, side: number, colors: number): string[] {
  const cells = side * side;
  const third = Math.floor(cells / 3);
  const first = colors === 3 ? third : between(next, [third, cells - third]);
  const text =
    colors === 3
      ? "abc".repeat(third)
      : "a".repeat(first) + "b".repeat(cells - first);
  return rowsOf(shuffler(next)([...text]).join(""), side);
}

const shift: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const [side, colors] = pick(next, shape.kinds);
    const goal = goalOf(next, side, colors);
    const { far } = search({ rows: goal, goal });
    const wanted = between(next, shape.pushes);
    const starts = [...far].filter(([, pushes]) => pushes === wanted);
    if (starts.length === 0) return { no: "no start that far" };
    const [start] = pick(next, starts);
    const data = { rows: rowsOf(start, side), goal };
    const found = study(data);
    const no = offAim(data, found, aim);
    if (no) return { no };
    const effort = scoreOf(data, found);
    const [least, most] = EFFORTS[aim];
    if (effort < least || effort > most) return { no: "effort off the aim" };
    return {
      data,
      effort,
      facts: {
        side,
        colors,
        pushes: found.pushes,
        "pushes that put no more right": found.flat,
      },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...shift });
