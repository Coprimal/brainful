// Makes boards of Knight's Tour: a random walk of the knight is the tour, and
// every square it did not take is closed. How hard the board is comes from the
// jumps at which another one would lose the tour.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type KnightData } from "../../src/core/types/knight.ts";
import {
  type Board,
  boardOf,
  type Walk,
  waysOn,
} from "../../src/core/types/knight-sim.ts";
import { finish } from "../../src/core/types/knight-solve.ts";
import { TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];
type Size = readonly [rows: number, columns: number];

/** What the boards of an aim are like. */
type Shape = {
  sizes: readonly Size[];
  squares: Range;
  /** Whether the walk starts in a corner of the whole square. */
  corner?: true;
  /** Jumps of a tour at which another one loses, as a mean over the play. */
  wrong: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    sizes: [
      [3, 4],
      [4, 4],
      [4, 5],
    ],
    squares: [9, 11],
    wrong: [0, 0],
  },
  medium: {
    sizes: [
      [4, 4],
      [4, 5],
      [5, 5],
    ],
    squares: [11, 12],
    wrong: [1, 2],
  },
  hard: {
    sizes: [
      [5, 5],
      [6, 6],
    ],
    squares: [19, 30],
    corner: true,
    wrong: [7, Number.POSITIVE_INFINITY],
  },
};

/** The choices an easy board leaves at the least, whatever is taken. */
const EASY_CHOICES = 2;
/** Walks from which a tour goes on; past this many the search gives up. */
const STATES = 60_000;

/** The board without its lines of closed squares on the edges. */
function trimmed(rows: readonly string[]): string[] {
  const open = (line: string) => /[S.]/.test(line);
  const end = rows.length - [...rows].reverse().findIndex(open);
  const kept = rows.slice(rows.findIndex(open), end);
  const columns = [...(kept[0] ?? "")].map((_, x) =>
    open(kept.map((row) => row[x]).join("")),
  );
  const [from, to] = [columns.indexOf(true), columns.lastIndexOf(true) + 1];
  return kept.map((row) => row.slice(from, to));
}

function same(data: unknown): string {
  const rows = trimmed((data as KnightData).rows);
  return TURNS.map((turn) => turnRows(rows, turn).join("/")).sort()[0];
}

/** Equal for two walks with the same squares taken and the same last one: what
 * can follow is the same. */
const keyOf = (walk: Walk): number =>
  walk.reduce((sum, i) => sum + 2 ** i, 0) * 64 + (walk[walk.length - 1] ?? 0);

/** Whether a tour goes on from a walk. */
function searcher(b: Board) {
  const known = new Map<number, boolean>();
  const seen = { unsure: false };
  const wins = (walk: Walk): boolean => {
    const key = keyOf(walk);
    let answer = known.get(key);
    if (answer === undefined) {
      const tour = finish(b, walk);
      if (tour === "unknown") seen.unsure = true;
      answer = Array.isArray(tour);
      known.set(key, answer);
    }
    return answer;
  };
  return { wins, seen };
}

/**
 * The mean number of jumps of a tour at which another jump loses, when each
 * jump that keeps a tour open is taken as often as the others.
 */
function wrongJumps(data: KnightData): { wrong: number; unsure: boolean } {
  const b = boardOf(data);
  const { wins, seen } = searcher(b);
  const known = new Map<number, number>();
  const from = (walk: Walk): number => {
    if (walk.length === b.size || seen.unsure) return 0;
    const key = keyOf(walk);
    let mean = known.get(key);
    if (mean !== undefined) return mean;
    const ways = waysOn(b, walk);
    const good = ways.filter((i) => wins([...walk, i]));
    if (good.length === 0 || known.size >= STATES) {
      seen.unsure = true;
      return 0;
    }
    // Added from the least up, so that a turned board gives the same number.
    const rest = good
      .map((i) => from([...walk, i]))
      .sort((p, q) => p - q)
      .reduce((sum, n) => sum + n, 0);
    mean = (good.length < ways.length ? 1 : 0) + rest / good.length;
    known.set(key, mean);
    return mean;
  };
  const wrong = from([b.start]);
  return { wrong, unsure: seen.unsure };
}

/** The fewest choices on a tour of a board on which every play is one. */
function choices(b: Board, walk: Walk): number {
  if (walk.length === b.size) return 0;
  const ways = waysOn(b, walk);
  const rest = ways.map((i) => choices(b, [...walk, i]));
  return (ways.length > 1 ? 1 : 0) + Math.min(...rest);
}

/**
 * Whether the squares left after a jump show at once that it was wrong: no
 * jump is left, a square can't be reached, or two have only one way in.
 */
function shows(b: Board, walk: Walk): boolean {
  if (waysOn(b, walk).length === 0) return true;
  const at = walk[walk.length - 1];
  let ends = 0;
  for (let i = 0; i < b.open.length; i++) {
    if (!b.open[i] || walk.includes(i)) continue;
    const ways = b.near[i].filter((n) => n === at || !walk.includes(n)).length;
    if (ways === 0) return true;
    if (ways === 1) ends++;
  }
  return ends > 1;
}

/** Whether every wrong jump there is shows at once. */
function allShow(b: Board): boolean {
  const { wins } = searcher(b);
  const done = new Set<string>();
  const look = (walk: Walk): boolean => {
    if (walk.length === b.size) return true;
    const key = `${walk[walk.length - 1]} ${[...walk].sort().join()}`;
    if (done.has(key)) return true;
    done.add(key);
    return waysOn(b, walk).every((i) => {
      const to = [...walk, i];
      return wins(to) ? look(to) : shows(b, to);
    });
  };
  return look([b.start]);
}

const scoreOf = (squares: number, wrong: number): number =>
  Math.round(50 * squares + 200 * wrong);

function effortOf(data: unknown): number {
  const level = data as KnightData;
  const { wrong, unsure } = wrongJumps(level);
  if (unsure) throw new Error("effortOf: the search gave up");
  return scoreOf(boardOf(level).size, wrong);
}

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

/** A random walk of the knight as a level, or null when it got stuck. */
function planted(next: () => number, shape: Shape): KnightData | null {
  const [h, w] = pick(next, shape.sizes);
  const length = between(next, shape.squares);
  const all = boardOf({
    rows: Array.from({ length: h }, (_, y) =>
      (y ? "." : "S").concat(".".repeat(w - 1)),
    ),
  });
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  const walk = [
    shape.corner ? pick(next, corners) : Math.floor(next() * w * h),
  ];
  while (walk.length < length) {
    const ways = waysOn(all, walk);
    if (ways.length === 0) return null;
    walk.push(pick(next, ways));
  }
  const cells = Array.from({ length: w * h }, (_, i) =>
    i === walk[0] ? "S" : walk.includes(i) ? "." : "#",
  );
  return {
    rows: trimmed(
      Array.from({ length: h }, (_, y) =>
        cells.slice(y * w, (y + 1) * w).join(""),
      ),
    ),
  };
}

const knight: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const data = planted(next, shape);
    if (!data) return { no: "the walk got stuck" };
    const b = boardOf(data);
    const easy = direct(data);
    if (easy !== (aim === "easy")) {
      return { no: easy ? "no jump can lose" : "a jump can lose" };
    }
    if (aim === "medium" && !allShow(b)) return { no: "a wrong jump hides" };
    const { wrong, unsure } = wrongJumps(data);
    if (unsure) return { no: "the search gave up" };
    const [least, most] = shape.wrong;
    if (wrong < least || wrong > most) return { no: "wrong jumps off the aim" };
    const facts: Record<string, number> = {
      squares: b.size,
      "jumps with a wrong one on offer": Math.round(100 * wrong) / 100,
      columns: data.rows[0].length,
      rows: data.rows.length,
    };
    if (aim === "easy") {
      const fewest = choices(b, [b.start]);
      if (fewest < EASY_CHOICES) return { no: "too few choices" };
      facts["jumps that are a choice"] = fewest;
    }
    return { data, effort: scoreOf(b.size, wrong), facts };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...knight });
