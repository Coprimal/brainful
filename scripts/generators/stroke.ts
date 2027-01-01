// Makes boards of One Stroke: a walk from dot to dot along lines not drawn yet,
// so that the figure can be drawn in one go.
import type { Ranked } from "../../src/core/level.ts";
import { direct, exam, type StrokeData } from "../../src/core/types/stroke.ts";
import { rate } from "../../src/core/types/stroke-rate.ts";
import { canFinish, levelProblem } from "../../src/core/types/stroke-sim.ts";
import { TURNS } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  lines: Range;
  /** Dots along each side of the grid that the walk goes on. */
  grid: Range;
  /** Whether the walk ends where it began: then any dot will do as a start. */
  closed: boolean;
};

// 4 wide only: on 3 by 3 spots most figures stand on the same dots.
const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { lines: [5, 9], grid: [4, 4], closed: true },
  medium: { lines: [10, 12], grid: [4, 4], closed: false },
  hard: { lines: [13, 22], grid: [4, 4], closed: false },
};

/** The most figures on the same dots: a few dots can stand in few ways. */
const SAME_DOTS = 3;

/** Walks drawn in one try of an easy board: few close into a fair figure. */
const EASY_WALKS = 4;

/** Neighbouring dots of the grid are this far apart. */
const APART = 2;

const NEXT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** The number of dots a walk can start at. */
const starts = (d: StrokeData): number =>
  d.dots.filter((_, i) => canFinish(d, [i])).length;

function effortOf(data: unknown): number {
  const d = data as StrokeData;
  const rating = rate(d);
  return (
    100 * d.lines.length +
    (starts(d) === 2 ? 300 : 0) +
    10 * (rating === "unrated" ? 0 : rating.score)
  );
}

/** Where the dots stand, as the least of the 8 turns of the figure. */
const dotsOf = (data: StrokeData): string =>
  TURNS.map((turn) => {
    const { dots } = exam.vary(data, turn, (list) => [...list]) as StrokeData;
    const left = Math.min(...dots.map((p) => p.x));
    const top = Math.min(...dots.map((p) => p.y));
    return dots
      .map((p) => `${p.x - left},${p.y - top}`)
      .sort()
      .join(" ");
  }).sort()[0];

export function maker(): Generator {
  /** The dots of all figures given out -> how often. */
  const used = new Map<string, number>();
  const count = (dots: string) => used.set(dots, (used.get(dots) ?? 0) + 1);
  /** One walk, and the board it draws or why it is none. */
  const walked = (next: () => number, aim: Ranked) => {
    const shape = SHAPES[aim];
    const draw = (least: number, most: number) =>
      least + Math.floor(next() * (most - least + 1));
    const grid = draw(...shape.grid);
    const length = draw(...shape.lines);

    /** Spots as y * grid + x; the lines as "a b", the lower spot first. */
    const walk = [draw(0, grid * grid - 1)];
    const drawn = new Set<string>();
    while (drawn.size < length) {
      const at = walk[walk.length - 1];
      const [x, y] = [at % grid, Math.floor(at / grid)];
      const lineOf = (a: number, b: number) =>
        [a, b].sort((p, q) => p - q).join(" ");
      const ways = NEXT.flatMap(([dx, dy]) => {
        const [nx, ny] = [x + dx, y + dy];
        if (nx < 0 || ny < 0 || nx >= grid || ny >= grid) return [];
        const to = ny * grid + nx;
        const line = lineOf(at, to);
        // Crossed diagonals look like a dot on an easy board.
        const crosses =
          aim === "easy" &&
          dx !== 0 &&
          dy !== 0 &&
          drawn.has(lineOf(y * grid + nx, ny * grid + x));
        return drawn.has(line) || crosses ? [] : [{ to, line }];
      });
      if (ways.length === 0) return { no: "walk stuck" };
      const way = ways[draw(0, ways.length - 1)];
      walk.push(way.to);
      drawn.add(way.line);
    }
    if ((walk[0] === walk[walk.length - 1]) !== shape.closed) {
      return { no: shape.closed ? "not closed" : "closed" };
    }

    const spots = [...new Set(walk)].sort((a, b) => a - b);
    const data: StrokeData = {
      dots: spots.map((s) => ({
        x: APART * (s % grid),
        y: APART * Math.floor(s / grid),
      })),
      lines: [...drawn]
        .map((line) => {
          const [a, b] = line.split(" ").map((s) => spots.indexOf(Number(s)));
          return [a, b] as [number, number];
        })
        .sort(([a, b], [c, e]) => a - c || b - e),
    };
    if (levelProblem(data)) return { no: "not a level" };
    const degrees = data.dots.map(
      (_, i) => data.lines.filter((line) => line.includes(i)).length,
    );
    // A plain ring or a plain path has nothing to choose.
    if (Math.max(...degrees) < 4) return { no: "nothing to choose" };
    if (aim === "easy" && !direct(data)) return { no: "not direct" };
    const dots = dotsOf(data);
    if ((used.get(dots) ?? 0) >= SAME_DOTS) return { no: "dots used often" };
    count(dots);
    return {
      data,
      effort: effortOf(data),
      facts: {
        lines: data.lines.length,
        dots: data.dots.length,
        "dots that can start": starts(data),
        "most lines at a dot": Math.max(...degrees),
      },
    };
  };
  return {
    make(next, aim) {
      let made = walked(next, aim);
      const walks = aim === "easy" ? EASY_WALKS : 1;
      for (let i = 1; i < walks && "no" in made; i++) made = walked(next, aim);
      return made;
    },
    same(data) {
      const look = exam.look as NonNullable<typeof exam.look>;
      // Where on the grid the figure lies does not count, as `look` says.
      return TURNS.map((turn) =>
        look(exam.vary(data, turn, (list) => [...list])),
      ).sort()[0];
    },
    known(data) {
      count(dotsOf(data as StrokeData));
    },
    effortOf,
  };
}
