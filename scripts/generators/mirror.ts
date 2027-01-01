// Makes boards of Symmetry: a shape with a mirror line is grown and cut into
// pieces, and the type's own search counts how many ways of joining them have
// such a line.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  type Cell,
  connected,
  likeness,
  pieceProblem,
  turned,
  turnsOf,
} from "../../src/core/pieces.ts";
import {
  direct,
  type MirrorData,
  solution,
} from "../../src/core/types/mirror.ts";
import type { Line } from "../../src/core/types/mirror-sim.ts";
import { ways } from "../../src/core/types/mirror-solve.ts";
import { shuffler, TURNS, turnRows, turnSize } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  /** Cells along each side of the board. */
  board: Range;
  pieces: Range;
  /** Cells of all pieces. */
  cells: Range;
  /** All ways to join the pieces for each one that wins. */
  ratio: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  // Not below 8: two squares or two bars win however they are joined.
  easy: { board: [6, 7], pieces: [2, 2], cells: [7, 16], ratio: [8, 40] },
  medium: { board: [7, 7], pieces: [3, 3], cells: [9, 14], ratio: [70, 200] },
  hard: {
    board: [7, 8],
    pieces: [3, 4],
    cells: [11, 18],
    ratio: [300, Number.POSITIVE_INFINITY],
  },
};

/** The least cells of a piece, and the cuts of one shape that are tried. */
const LEAST_CELLS = 3;
const CUTS = 20;

const NEXT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Where a cell goes in each mirror line, on a grid of `side` cells a side. */
const IMAGES: Readonly<Record<Line, (c: Cell, side: number) => Cell>> = {
  "|": ([x, y], side) => [side - 1 - x, y],
  "-": ([x, y], side) => [x, side - 1 - y],
  "\\": ([x, y]) => [y, x],
  "/": ([x, y], side) => [side - 1 - y, side - 1 - x],
};
const LINES = Object.keys(IMAGES) as Line[];

const key = ([x, y]: Cell) => `${x},${y}`;

/** The picture of the cells, moved to the top left corner. */
function picture(cells: readonly Cell[]): string[] {
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const on = new Set(cells.map(([x, y]) => `${x - left},${y - top}`));
  return Array.from({ length: Math.max(...ys) - top + 1 }, (_, y) =>
    Array.from({ length: Math.max(...xs) - left + 1 }, (_, x) =>
      on.has(`${x},${y}`) ? "#" : ".",
    ).join(""),
  );
}

const beside = (cells: readonly Cell[], has: (c: Cell) => boolean): Cell[] =>
  cells.flatMap(([x, y]) =>
    NEXT.map(([dx, dy]): Cell => [x + dx, y + dy]).filter(has),
  );

/**
 * A shape of `size` cells or one more that is its own image in `line`, grown
 * from the middle of a `side` by `side` grid.
 */
function mirrored(
  draw: (most: number) => number,
  line: Line,
  size: number,
  side: number,
): Cell[] {
  const image = (c: Cell) => IMAGES[line](c, side);
  const all = new Map<string, Cell>();
  const add = (c: Cell) => all.set(key(c), c).set(key(image(c)), image(c));
  const middle = (side - 1) >> 1;
  add([middle, middle]);
  const inside = ([x, y]: Cell) => x >= 0 && y >= 0 && x < side && y < side;
  while (all.size < size) {
    const next = beside(
      [...all.values()],
      (c) => inside(c) && !all.has(key(c)),
    );
    add(next[draw(next.length - 1)]);
  }
  return [...all.values()];
}

/** The shape cut into `count` pieces that hang together, grown from seeds. */
function cut(
  draw: (most: number) => number,
  cells: readonly Cell[],
  count: number,
): Cell[][] {
  const left = new Map(cells.map((c) => [key(c), c]));
  const take = (from: Cell[]): Cell => {
    const c = from[draw(from.length - 1)];
    left.delete(key(c));
    return c;
  };
  const parts = Array.from({ length: count }, () => [take([...left.values()])]);
  while (left.size > 0) {
    const open = parts
      .map((part) => ({ part, next: beside(part, (c) => left.has(key(c))) }))
      .filter(({ next }) => next.length > 0);
    // The smallest one grows, so that the pieces stay alike in size.
    const least = Math.min(...open.map(({ part }) => part.length));
    const small = open.filter(({ part }) => part.length <= least + 1);
    const { part, next } = small[draw(small.length - 1)];
    part.push(take(next));
  }
  return parts;
}

const isPair = (a: readonly string[], b: readonly string[]): boolean =>
  likeness(a.map((row) => [...row].reverse().join(""))) === likeness(b);

/** Whether turning one piece is all that a winning way takes. */
const oneTurn = (d: MirrorData): boolean =>
  d.pieces.some((piece, k) =>
    turnsOf(piece)
      .slice(1)
      .some(
        ({ rot }) =>
          (ways(
            {
              ...d,
              pieces: d.pieces.map((p, i) => (i === k ? turned(p, rot) : p)),
            },
            false,
          )?.good ?? 0) > 0,
      ),
  );

const effortFrom = ({ all, good }: { all: number; good: number }): number =>
  Math.round(700 * Math.log10(all / good));

function effortOf(data: unknown): number {
  const found = ways(data as MirrorData, true);
  return found?.good ? effortFrom(found) : 0;
}

export function maker(): Generator {
  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const draw = (most: number) => Math.floor(next() * (most + 1));
      const between = ([least, most]: Range) => least + draw(most - least);
      const count = between(shape.pieces);
      const side = between(shape.board);
      const line = LINES[draw(LINES.length - 1)];
      // Its line runs through the middle of a cell or between two of them.
      const grid = side - draw(1);
      const cells = mirrored(draw, line, between(shape.cells), grid);
      // A diagonal line can leave two halves that only meet at a corner.
      if (!connected(cells)) return { no: "shape in two" };
      // A cut often leaves a piece that is too small or too large: try again.
      let parts: string[][] | undefined;
      for (let i = 0; i < CUTS && !parts; i++) {
        const cuts = cut(draw, cells, count);
        if (cuts.some((part) => part.length < LEAST_CELLS)) continue;
        const pictures = cuts.map(picture);
        if (pictures.every((p) => pieceProblem(p) === null)) parts = pictures;
      }
      if (!parts) return { no: "no cut in good pieces" };
      if (aim !== "easy") {
        // Alike pieces make the counts of `ways` less exact.
        if (new Set(parts.map(likeness)).size < count) {
          return { no: "two pieces alike" };
        }
        const pair = parts.some((a, i) =>
          parts.some((b, k) => k > i && isPair(a, b)),
        );
        if (pair) return { no: "a mirror pair" };
      }
      // An easy board needs no turn; the others may start any way round.
      const pieces = shuffler(next)(
        aim === "easy" ? parts : parts.map((p) => turned(p, draw(3))),
      );
      const data: MirrorData = { w: side, h: side, pieces };

      // The cheap looks first: they count no turns.
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      if (aim === "medium") {
        if (ways(data, false)?.good !== 0) return { no: "needs no turn" };
        if (!oneTurn(data)) return { no: "more than one turn" };
      }
      const found = ways(data, true);
      if (!found?.good) return { no: "too many ways to count" };
      const ratio = found.all / found.good;
      const [least, most] = shape.ratio;
      if (ratio < least || ratio > most) return { no: "share of winning ways" };
      if (!solution(data)) return { no: "no solution in the budget" };
      return {
        data,
        effort: effortFrom(found),
        facts: {
          board: side,
          pieces: count,
          "cells of the shape": cells.length,
          "ways for each winning one": Math.round(ratio),
        },
      };
    },
    same(data) {
      const { w, h, pieces } = data as MirrorData;
      const texts = TURNS.map((turn) => {
        const [tw, th] = turnSize(w, h, turn);
        return canonical({
          w: tw,
          h: th,
          // A piece can be turned in play, so how it lies does not count.
          pieces: pieces
            .map((p) => {
              const q = turnRows(p, turn);
              return [0, 1, 2, 3].map((r) => turned(q, r).join("/")).sort()[0];
            })
            .sort(),
        });
      });
      return texts.sort()[0];
    },
    effortOf,
  };
}
