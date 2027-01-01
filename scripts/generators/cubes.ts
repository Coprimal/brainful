// Makes rounds of Count the Cubes: random buildings for each kind of question,
// and the answer counted by the type itself. No building is asked twice in a
// batch, but for the painted box and the single hole of a medium round, of
// which there are only a few: each pair of them is used as evenly as it goes.
import { canonical } from "../../src/core/canonical.ts";
import { direct, exam, seen } from "../../src/core/types/cubes.ts";
import {
  answerOf,
  type CubesData,
  type Hole,
  type Kind,
  levelProblem,
  type Row,
} from "../../src/core/types/cubes-sim.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

const RANKS: Readonly<Record<Kind, number>> = {
  stack: 0,
  missing: 1,
  painted: 2,
  drilled: 3,
};

const highest = (row: Row): number =>
  row.kind === "drilled"
    ? row.size
    : Math.max(...row.heights.flatMap((line) => Array.from(line, Number)));

function effortOf(data: unknown): number {
  const { rows } = data as CubesData;
  return (
    500 * Math.max(...rows.map((row) => RANKS[row.kind])) +
    100 * Math.max(...rows.map(highest)) +
    rows.reduce((sum, row) => sum + answerOf(row), 0)
  );
}

const turned = (row: Row, turn: Turn): Row =>
  (exam.vary({ rows: [row] }, turn, (list) => [...list]) as CubesData).rows[0];

const textOf = (row: Row): string =>
  canonical(
    row.kind === "drilled"
      ? {
          ...row,
          holes: row.holes.map((h) => `${h.axis}${h.a}${h.b}`).sort(),
        }
      : row,
  );

/** One text for a question however its building is turned. */
const keyOf = (row: Row): string =>
  TURNS.map((turn) => textOf(turned(row, turn))).sort()[0];

/** One text for a building, whatever is asked about it. */
const shapeOf = (row: Row): string =>
  row.kind === "drilled"
    ? keyOf(row)
    : keyOf({ kind: "stack", heights: row.heights });

/** Whether the building shows: as `seen` says of a round it is alone in but
 * for two that always do. */
const seenOf = (row: Row) =>
  seen({
    rows: [
      row,
      { kind: "stack", heights: ["1"] },
      { kind: "stack", heights: ["2"] },
    ],
  });

type Range = readonly [least: number, most: number];

type Draw = {
  int(range: Range): number;
  pick<T>(list: readonly T[]): T;
  shuffled<T>(list: readonly T[]): T[];
};

function drawing(next: () => number): Draw {
  const int = ([least, most]: Range) =>
    least + Math.floor(next() * (most - least + 1));
  return {
    int,
    pick: (list) => list[int([0, list.length - 1])],
    shuffled: shuffler(next),
  };
}

/** Where a building stands and how many cubes it has. */
type Plot = {
  floors: readonly Range[];
  high: number;
  cubes: Range;
};

const EASY: Plot = {
  floors: [
    [2, 2],
    [3, 2],
    [2, 3],
  ],
  high: 3,
  cubes: [4, 10],
};
const MEDIUM: Plot = {
  floors: [
    [3, 3],
    [3, 3],
    [3, 2],
    [2, 3],
  ],
  high: 3,
  cubes: [8, 12],
};
const HARD: Plot = {
  floors: [
    [4, 4],
    [4, 3],
    [3, 4],
  ],
  high: 4,
  cubes: [16, 30],
};
const PAINTED: Plot = {
  floors: [
    [3, 3],
    [4, 3],
    [3, 4],
    [4, 4],
  ],
  high: 3,
  cubes: [12, 24],
};

/** Whether the towers stand side by side, as one building. */
function isOne(high: readonly number[][]): boolean {
  const left = new Set(
    high.flatMap((line, y) =>
      line.flatMap((h, x) => (h > 0 ? [`${x},${y}`] : [])),
    ),
  );
  const queue = [...left].slice(0, 1);
  for (const at of queue) {
    left.delete(at);
    const [x, y] = at.split(",").map(Number);
    for (const next of [
      `${x + 1},${y}`,
      `${x - 1},${y}`,
      `${x},${y + 1}`,
      `${x},${y - 1}`,
    ])
      if (left.has(next) && !queue.includes(next)) queue.push(next);
  }
  return left.size === 0;
}

/** Random heights; one building, with a cube on every outer line. */
function building(draw: Draw, plot: Plot): string[] {
  const [w, d] = draw.pick(plot.floors);
  for (;;) {
    const high = Array.from({ length: d }, () => Array<number>(w).fill(0));
    for (let n = draw.int(plot.cubes); n > 0; ) {
      const line = high[draw.int([0, d - 1])];
      const x = draw.int([0, w - 1]);
      if (line[x] < plot.high) {
        line[x]++;
        n--;
      } else if (high.every((l) => l.every((h) => h === plot.high))) break;
    }
    const edges = [
      high[0],
      high[d - 1],
      high.map((l) => l[0]),
      high.map((l) => l[w - 1]),
    ];
    if (edges.every((line) => line.some((h) => h > 0)) && isOne(high))
      return high.map((line) => line.join(""));
  }
}

/** The boxes two cubes high on up to 3x3, each with a count worth asking. */
const BOXES: readonly Row[] = (
  [
    [1, 2, 4],
    [1, 3, 3],
    [1, 3, 4],
    [2, 2, 3],
    [2, 3, 2],
    [2, 3, 3],
    [3, 3, 1],
    [3, 3, 2],
    [3, 3, 3],
  ] as const
).map(([w, d, sides]) => ({
  kind: "painted",
  heights: Array<string>(d).fill("2".repeat(w)),
  sides,
}));

const AXES = ["x", "y", "z"] as const;

const holesOf = (size: number): Hole[] =>
  AXES.flatMap((axis) =>
    Array.from({ length: size * size }, (_, i) => ({
      axis,
      a: i % size,
      b: Math.floor(i / size),
    })),
  );

/** Whether two holes have a cube in common. */
function crosses(p: Hole, q: Hole): boolean {
  if (p.axis === q.axis) return false;
  const at = (h: Hole) => {
    if (h.axis === "x") return { y: h.a, z: h.b, x: undefined };
    if (h.axis === "y") return { x: h.a, z: h.b, y: undefined };
    return { x: h.a, y: h.b, z: undefined };
  };
  const [one, two] = [at(p), at(q)];
  return AXES.every(
    (k) => one[k] === undefined || two[k] === undefined || one[k] === two[k],
  );
}

/** Three holes that cross: in one place, in two, or, seldom, all three in one
 * cube. The cubes left differ with it, so that the size of the cube alone does
 * not tell them. */
function crossing(draw: Draw): Row {
  const size = draw.pick([3, 4]);
  const places = draw.pick([1, 1, 1, 1, 1, 2, 2, 2, 2, 3]);
  const all = holesOf(size);
  for (;;) {
    const holes = draw.shuffled(all).slice(0, 3);
    const [p, q, r] = holes;
    const pairs = [crosses(p, q), crosses(p, r), crosses(q, r)];
    if (pairs.filter(Boolean).length === places)
      return { kind: "drilled", size, holes };
  }
}

const isBox = (heights: readonly string[]): boolean =>
  new Set(heights.join("")).size === 1;

/** A painted building that is no box. */
function painted(draw: Draw): Row | null {
  const heights = building(draw, PAINTED);
  const sides = draw.int([1, 4]);
  const row: Row = { kind: "painted", heights, sides };
  return isBox(heights) || answerOf(row) < 3 ? null : row;
}

/** Tries for one question. */
const ROW_TRIES = 500;

/** A generator for one batch. */
export function maker(): Generator {
  /** The questions so far, but for the boxes and single holes. */
  const used = new Set<string>();
  /** How often each box, single hole and pair of the two was asked. */
  const uses = new Map<string, number>();
  const usesOf = (key: string) => uses.get(key) ?? 0;

  /** The single holes of cubes up to 3, each only once however turned. */
  const singles: Row[] = [];
  const seenKeys = new Set<string>();
  for (const size of [2, 3]) {
    for (const hole of holesOf(size)) {
      const row: Row = { kind: "drilled", size, holes: [hole] };
      const key = keyOf(row);
      if (!seenKeys.has(key)) singles.push(row);
      seenKeys.add(key);
    }
  }

  const remember = (rows: readonly Row[]) => {
    const few: string[] = [];
    for (const row of rows) {
      const key = keyOf(row);
      const isBoxRow = BOXES.some((box) => keyOf(box) === key);
      if (isBoxRow || (row.kind === "drilled" && row.holes.length === 1)) {
        few.push(key);
        uses.set(key, usesOf(key) + 1);
      } else used.add(key);
    }
    if (few.length === 2) {
      const pair = few.sort().join("|");
      uses.set(pair, usesOf(pair) + 1);
    }
  };

  return {
    make(next, aim) {
      const draw = drawing(next);
      const rows: Row[] = [];
      const shapes = new Set<string>();
      /** Adds a question as `one` draws it, new and fit for the round. */
      const add = (
        one: () => Row | null,
        isFit: (row: Row) => boolean,
      ): boolean => {
        for (let t = 0; t < ROW_TRIES; t++) {
          const row = one();
          if (!row || answerOf(row) < 2 || !isFit(row)) continue;
          if (used.has(keyOf(row)) || shapes.has(shapeOf(row))) continue;
          rows.push(row);
          shapes.add(shapeOf(row));
          return true;
        }
        return false;
      };
      const of = (kind: "stack" | "missing", plot: Plot) => (): Row => ({
        kind,
        heights: building(draw, plot),
      });
      const isInSight = (row: Row) => seenOf(row) !== "never";

      let isMade: boolean;
      if (aim === "easy") {
        const isEasy = (row: Row) =>
          answerOf(row) <= 10 && seenOf(row) === "home";
        const third = draw.pick(["stack", "missing"] as const);
        isMade = [
          of("stack", EASY),
          of("missing", EASY),
          of(third, EASY),
        ].every((one) => add(one, isEasy));
      } else if (aim === "medium") {
        // One of the two must have a tower that only a turn shows.
        const hidden = draw.pick(["stack", "missing"] as const);
        isMade = (["stack", "missing"] as const).every((kind) =>
          add(
            of(kind, MEDIUM),
            (row) =>
              isInSight(row) && (kind !== hidden || seenOf(row) === "turned"),
          ),
        );
        const holes = singles.map((row) => keyOf(row));
        const pairs = BOXES.flatMap((box) => {
          const b = keyOf(box);
          return singles.map((hole, i) => {
            const h = holes[i];
            const pair = [b, h].sort().join("|");
            const rank = 1000 * usesOf(pair) + usesOf(b) + usesOf(h) + next();
            return { box, hole, rank };
          });
        });
        const { box, hole } = pairs.reduce((best, p) =>
          p.rank < best.rank ? p : best,
        );
        for (const row of [box, hole]) {
          rows.push(turned(row, draw.pick(TURNS)));
        }
      } else {
        const more = draw
          .shuffled(["stack", "painted", "drilled"] as const)
          .slice(0, 2);
        isMade = (["missing", "painted", "drilled", ...more] as const).every(
          (kind) =>
            add(
              kind === "painted"
                ? () => painted(draw)
                : kind === "drilled"
                  ? () => crossing(draw)
                  : of(kind, HARD),
              isInSight,
            ),
        );
      }
      if (!isMade) return { no: "no building left" };

      const data: CubesData = { rows: draw.shuffled(rows) };
      const problem = levelProblem(data);
      if (problem) return { no: problem };
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      const sight = seen(data);
      if (sight === "never") return { no: "hidden" };
      if (aim === "medium" && sight !== "turned") return { no: "all in sight" };
      // The effort of a hard round stands above every medium one by it.
      if (aim === "hard" && Math.max(...rows.map(highest)) < 4) {
        return { no: "no tower of 4" };
      }
      remember(data.rows);
      const answers = data.rows.map(answerOf);
      return {
        data,
        effort: effortOf(data),
        facts: {
          questions: rows.length,
          "highest tower": Math.max(...rows.map(highest)),
          "widest floor": Math.max(
            ...rows.map((row) =>
              row.kind === "drilled"
                ? row.size
                : Math.max(row.heights.length, row.heights[0].length),
            ),
          ),
          "greatest answer": Math.max(...answers),
          "answers added up": answers.reduce((a, b) => a + b),
          "a tower shows only after a turn": sight === "turned" ? 1 : 0,
        },
      };
    },
    same(data) {
      return canonical((data as CubesData).rows.map(keyOf).sort());
    },
    effortOf,
    known(data) {
      remember((data as CubesData).rows);
    },
  };
}
