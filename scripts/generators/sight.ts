// Makes boards of Lines of Sight: a full board at random, what is seen of it
// from the edges, and shapes and views taken away for as long as it stays the
// only answer. How hard it is comes from the cells left open, the rounds of
// looks at one line at a time, and the search.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type SightData } from "../../src/core/types/sight.ts";
import {
  flip,
  NONE,
  SIDES,
  seen,
  shapesOf,
} from "../../src/core/types/sight-sim.ts";
import {
  looks,
  type Options,
  openOptions,
  search,
  settled,
} from "../../src/core/types/sight-solve.ts";
import {
  relabel,
  type Shuffled,
  shuffler,
  TURNS,
  turnRows,
} from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  n: number;
  shapes: number;
  /** Shapes that stay on the board. */
  givens: Range;
  /** Views that stay at the edges. */
  views: Range;
  /** The effort, so that no two aims overlap. */
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    n: 4,
    shapes: 2,
    // At most 4 of the 8 shapes are left to place.
    givens: [4, 5],
    views: [6, 12],
    effort: [0, 1599],
  },
  medium: {
    n: 4,
    shapes: 3,
    givens: [2, 2],
    views: [12, 15],
    effort: [1600, 2199],
  },
  hard: {
    n: 5,
    shapes: 3,
    givens: [0, 0],
    views: [8, 12],
    effort: [2200, 9999],
  },
};

const NAMES = ["a", "b", "c"];

/** A full board: each row and column holds each shape once. */
function filled(n: number, shapes: number, shuffled: Shuffled): string[] {
  const line = NAMES.slice(0, shapes).join("").padEnd(n, NONE);
  const rows: string[] = [];
  // Also no more empty cells in a column than it has in the end: then a row
  // that fits always exists, and trying again ends.
  const most = (c: string) => (c === NONE ? n - shapes : 1);
  const fits = (row: string) =>
    [...row].every((c, x) => rows.filter((r) => r[x] === c).length < most(c));
  while (rows.length < n) {
    const row = shuffled([...line]).join("");
    if (fits(row)) rows.push(row);
  }
  return rows;
}

const viewsOf = (rows: readonly string[]) => {
  const columns = rows.map((_, x) => rows.map((r) => r[x]).join(""));
  return {
    top: columns.map(seen).join(""),
    right: rows.map((r) => seen(flip(r))).join(""),
    bottom: columns.map((c) => seen(flip(c))).join(""),
    left: rows.map(seen).join(""),
  };
};

const givenCount = (d: SightData): number =>
  (d.givens ?? []).join("").replaceAll(NONE, "").length;

const viewCount = (d: SightData): number =>
  SIDES.map((side) => d[side])
    .join("")
    .replaceAll(NONE, "").length;

/**
 * Rounds of looks at every row and column, each round writing down the cells
 * that one look settles. Where that stops, a round of `both` reads a cell's
 * row and column together.
 */
function solveByLooks(d: SightData) {
  let options: Options = openOptions(d);
  let rounds = 0;
  let together = 0;
  for (;;) {
    const [byRow, byCol] = looks(d, options);
    const round = (both: boolean) =>
      options.map((row, y) =>
        row.map((o, x) => {
          const r = byRow[y][x];
          const c = byCol[y][x];
          if (r.length === 1) return r;
          if (c.length === 1) return c;
          const shared = [...r].filter((v) => c.includes(v));
          return both && shared.length === 1 ? shared[0] : o;
        }),
      );
    let next = round(false);
    if (next.join() === options.join()) {
      if (settled(options)) break;
      next = round(true);
      if (next.join() === options.join()) break;
      together++;
    } else rounds++;
    options = next;
  }
  return { rounds, together, done: settled(options) };
}

const proof = (data: SightData) => search(data, 2);

const alone = ({ found, spent }: ReturnType<typeof proof>) =>
  found.length === 1 && !spent;

/** Open cells, rounds, and the search; a log of what a search counts. */
const effortFrom = (d: SightData, steps: number): number =>
  d.n * d.n -
  givenCount(d) +
  50 * solveByLooks(d).rounds +
  Math.round(1000 * Math.log10(1 + steps));

/** The board with its views around it, which turns as one, shapes named in the
 * order they appear. */
function same(data: unknown): string {
  const d = data as SightData;
  const none = NONE.repeat(d.n);
  const board = [
    ` ${d.top} `,
    ...[...d.left].map((c, y) => `${c}${d.givens?.[y] ?? none}${d.right[y]}`),
    ` ${d.bottom} `,
  ];
  const texts = TURNS.map((turn) => {
    const text = turnRows(board, turn).join("/");
    const found = [...new Set(text.replace(/[^abc]/g, ""))];
    return relabel(found, NAMES)(text);
  }).sort();
  return `${d.shapes} ${texts[0]}`;
}

const sight: Generator = {
  make(next, aim) {
    const { n, shapes, givens, views, effort: window } = SHAPES[aim];
    const shuffled = shuffler(next);
    const board = filled(n, shapes, shuffled);
    const full = viewsOf(board);
    const givenCells = board
      .join("")
      .split("")
      .flatMap((c, i) => (c === NONE ? [] : [i]));
    const between = ([least, most]: Range) =>
      least + Math.floor(next() * (most - least + 1));
    const [fewest, most] = [between(givens), between(views)];
    // All views, and the most shapes there can be to start with.
    const kept = new Set(
      givens[1] > givens[0]
        ? givenCells
        : shuffled(givenCells).slice(0, fewest),
    );
    const shown = { ...full };
    const dataOf = (): SightData => ({
      n,
      shapes,
      ...shown,
      ...(kept.size > 0 && {
        givens: board.map((row, y) =>
          [...row].map((c, x) => (kept.has(y * n + x) ? c : NONE)).join(""),
        ),
      }),
    });
    const holds = (data: SightData) =>
      aim === "easy" ? direct(data) : alone(proof(data));
    // What goes: a view of a side, or a shape (easy).
    const parts: (readonly [
      side: (typeof SIDES)[number] | null,
      at: number,
    ])[] = SIDES.flatMap((side) =>
      Array.from({ length: n }, (_, i) => [side, i] as const),
    );
    if (givens[1] > givens[0]) {
      for (const i of givenCells) parts.push([null, i]);
    }
    for (const [side, at] of shuffled(parts)) {
      if (side === null) {
        if (kept.size <= fewest) continue;
        kept.delete(at);
        if (!holds(dataOf())) kept.add(at);
      } else {
        if (viewCount(dataOf()) <= most) continue;
        const was = shown[side];
        shown[side] = was.slice(0, at) + NONE + was.slice(at + 1);
        if (!holds(dataOf())) shown[side] = was;
      }
    }
    const data = dataOf();
    const result = proof(data);
    if (!alone(result)) return { no: "not one answer" };
    if (viewCount(data) > views[1]) return { no: "too many views" };
    if (givenCount(data) > givens[1]) return { no: "too many shapes" };
    const { rounds, together, done } = solveByLooks(data);
    if (aim === "easy") {
      if (!direct(data)) return { no: "not direct" };
      const none = NONE.repeat(n);
      const blind = { top: none, right: none, bottom: none, left: none };
      if (solveByLooks({ ...data, ...blind }).done) {
        return { no: "the views are not needed" };
      }
    }
    if (aim === "medium" && !(done && together === 1)) {
      return { no: done ? "no cell read both ways" : "needs a look ahead" };
    }
    // As the hand-made hard board: looks alone fill it, so there is always a
    // way on, but more than once a cell must be read both ways.
    if (aim === "hard" && !(done && together > 1)) {
      return { no: done ? "too plain" : "needs a look ahead" };
    }
    const effort = effortFrom(data, result.steps);
    if (effort < window[0] || effort > window[1]) {
      return { no: "outside its effort" };
    }
    return {
      data,
      effort,
      facts: {
        n,
        shapes: shapesOf(data).length,
        givens: givenCount(data),
        "shapes to place": n * shapes - givenCount(data),
        views: viewCount(data),
        rounds,
        "rounds read both ways": together,
        steps: result.steps,
      },
    };
  },
  same,
  effortOf: (data) =>
    effortFrom(data as SightData, proof(data as SightData).steps),
};

export const maker = (): Generator => ({ ...sight });
