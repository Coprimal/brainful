// Makes boards of Last Peg by playing backwards from one peg on a random
// outline, so that each can be won. How hard a board is comes from the jumps
// that lose and from how late that shows.
import type { Ranked } from "../../src/core/level.ts";
import type { PegsData } from "../../src/core/types/pegs.ts";
import { boardOf, type Jump, MIN_SIDE } from "../../src/core/types/pegs-sim.ts";
import { TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  side: Range;
  pegs: Range;
  /** Cells closed all over the rectangle, not only cut off at its corners. */
  scattered?: true;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  // With the corners alone there are too few boards that are played apart.
  easy: { side: [3, 5], pegs: [3, 5], scattered: true },
  medium: { side: [4, 5], pegs: [4, 6] },
  hard: { side: [5, 7], pegs: [8, 10] },
};

/** On a medium board, jumps left at most after one that has lost. */
const MEDIUM_DEPTH = 1;
/** On a hard one, the same as a mean over the jumps that lose. */
const HARD_DEPTH = 2;
/** More positions than this are not looked at. */
const BUDGET = 20_000;
/** The efforts of each aim, set around the hand-made levels. */
const EFFORTS: Readonly<Record<Ranked, Range>> = {
  easy: [300, 500],
  medium: [540, 1_150],
  hard: [1_400, 9_999],
};

type Study = {
  /** The jumps that lose, out of a position that still wins. */
  lost: number;
  /** How many jumps can follow such a one: the mean, and the most. */
  mean: number;
  deepest: number;
  /** Jumps at the start that lose. */
  first: number;
  /** The cells that some jump of some play touches, and those with a peg. */
  used: ReadonlySet<number>;
};

/** Every position that play can reach; null when there is no way, or more
 * positions than the budget. */
function study(data: PegsData): Study | null {
  const b = boardOf(data);
  const pegs = [...b.pegs];
  const used = new Set<number>();
  pegs.forEach((on, i) => {
    if (on) used.add(i);
  });
  /** Position -> whether it wins, and the most jumps from it. */
  const known = new Map<number, { wins: boolean; depth: number }>();
  let lost = 0;
  let sum = 0;
  let deepest = 0;
  let first = 0;
  const apply = ({ from, over, to }: Jump, back: boolean) => {
    pegs[from] = back;
    pegs[over] = back;
    pegs[to] = !back;
  };
  const go = (key: number, left: number): { wins: boolean; depth: number } => {
    const old = known.get(key);
    if (old) return old;
    const here = { wins: left === 1, depth: 0 };
    if (known.size > BUDGET) return here;
    known.set(key, here);
    const ends = b.jumps
      .filter((j) => pegs[j.from] && pegs[j.over] && !pegs[j.to])
      .map((j) => {
        used.add(j.from).add(j.over).add(j.to);
        apply(j, false);
        const end = go(key - 2 ** j.from - 2 ** j.over + 2 ** j.to, left - 1);
        apply(j, true);
        return end;
      });
    for (const end of ends) {
      here.wins ||= end.wins;
      here.depth = Math.max(here.depth, end.depth + 1);
    }
    if (here.wins) {
      const losing = ends.filter((end) => !end.wins);
      lost += losing.length;
      for (const { depth } of losing) {
        sum += depth;
        deepest = Math.max(deepest, depth);
      }
      // The start is the only position with all its pegs.
      if (left === count) first = losing.length;
    }
    return here;
  };
  const count = pegs.filter(Boolean).length;
  const start = pegs.reduce((key, on, i) => (on ? key + 2 ** i : key), 0);
  const { wins } = go(start, count);
  if (!wins || known.size > BUDGET) return null;
  return { lost, mean: lost ? sum / lost : 0, deepest, first, used };
}

/** The rows with every cell closed that is not one of `used`, and without the
 * closed lines on the edges, down to `least` lines. */
function drawn(
  { rows }: PegsData,
  used: ReadonlySet<number>,
  least: number,
): string[] {
  const w = rows[0].length;
  const grid = rows.map((row, y) =>
    [...row].map((c, x) => (used.has(y * w + x) ? c : "#")),
  );
  const closed = (line: readonly string[]) => line.every((c) => c === "#");
  const trimmed = (lines: string[][]): string[][] => {
    const out = [...lines];
    while (out.length > least && closed(out[0])) out.shift();
    while (out.length > least && closed(out[out.length - 1])) out.pop();
    return out;
  };
  const swapped = (lines: string[][]) =>
    lines[0].map((_, x) => lines.map((line) => line[x]));
  return trimmed(swapped(trimmed(swapped(grid)))).map((line) => line.join(""));
}

/** The cells that some jump of the outline goes from, over or to. */
const reached = (data: PegsData): Set<number> =>
  new Set(
    boardOf(data).jumps.flatMap(({ from, over, to }) => [from, over, to]),
  );

/** The least text over the 8 turns. */
const turnedText = (rows: readonly string[]): string =>
  TURNS.map((turn) => turnRows(rows, turn).join("/")).sort()[0];

/** The peg count, the mean depth of a lost jump and the losing first ones. */
const scoreOf = (pegs: number, { mean, first }: Study): number =>
  Math.round(100 * pegs + 200 * mean + 100 * first);

const pegsOf = ({ rows }: PegsData): number =>
  rows.join("").split("o").length - 1;

function effortOf(data: unknown): number {
  const level = data as PegsData;
  const found = study(level);
  if (!found) throw new Error("effortOf: a board that can't be won");
  return scoreOf(pegsOf(level), found);
}

/** The board as far as play can get: equal for two that are played alike. */
function same(data: unknown): string {
  const level = data as PegsData;
  const found = study(level);
  if (!found) throw new Error("same: a board that can't be won");
  return turnedText(drawn(level, found.used, 0));
}

/** Whether more than half of the holes are ones that play never gets to. */
const mostlyIdle = ({ rows }: PegsData, { used }: Study): boolean => {
  const holes = rows.join("").replaceAll("#", "").length;
  return 2 * (holes - used.size) > holes;
};

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** An empty board: a rectangle, some of its corners cut off. */
function outline(next: () => number, side: Range): string[] {
  const h = between(next, side);
  const w = between(next, side);
  const cut = between(next, [0, Math.floor((Math.min(w, h) - 1) / 2)]);
  return Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) =>
      Math.min(x, w - 1 - x) < cut && Math.min(y, h - 1 - y) < cut ? "#" : ".",
    ).join(""),
  );
}

/** An empty board: a rectangle with up to a third of its cells closed. */
function scattered(next: () => number, side: Range): string[] {
  const h = between(next, side);
  const w = between(next, side);
  const cells = Array.from({ length: w * h }, () => ".");
  for (let n = between(next, [0, Math.floor(cells.length / 3)]); n > 0; n--) {
    cells[Math.floor(next() * cells.length)] = "#";
  }
  return Array.from({ length: h }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  );
}

/** The board after jumps taken back from one peg; null when they run out. */
function backwards(next: () => number, shape: Shape): PegsData | null {
  const rows = (shape.scattered ? scattered : outline)(next, shape.side);
  const w = rows[0].length;
  const b = boardOf({ rows });
  const pegs = b.open.map(() => false);
  const cells = b.open.flatMap((open, i) => (open ? [i] : []));
  pegs[pick(next, cells)] = true;
  for (let n = between(next, shape.pegs); n > 1; n--) {
    const backs = b.jumps.filter(
      (j) => pegs[j.to] && !pegs[j.over] && !pegs[j.from],
    );
    if (backs.length === 0) return null;
    const { from, over, to } = pick(next, backs);
    pegs[from] = true;
    pegs[over] = true;
    pegs[to] = false;
  }
  return {
    rows: rows.map((row, y) =>
      [...row].map((c, x) => (pegs[y * w + x] ? "o" : c)).join(""),
    ),
  };
}

const pegs: Generator = {
  make(next, aim) {
    const built = backwards(next, SHAPES[aim]);
    if (!built) return { no: "no jump to take back" };
    const data = { rows: drawn(built, reached(built), MIN_SIDE) };
    const found = study(data);
    if (!found) return { no: "too many positions" };
    const { lost, mean, deepest } = found;
    if (aim === "easy" && lost > 0) return { no: "a jump can lose" };
    if (aim !== "easy" && lost === 0) return { no: "no jump can lose" };
    if (aim === "medium" && deepest > MEDIUM_DEPTH) {
      return { no: "a lost jump shows late" };
    }
    if (aim === "hard" && mean < HARD_DEPTH) {
      return { no: "lost jumps show early" };
    }
    const effort = scoreOf(pegsOf(data), found);
    const [least, most] = EFFORTS[aim];
    if (effort < least || effort > most) return { no: "effort off the aim" };
    if (mostlyIdle(data, found)) return { no: "mostly idle holes" };
    return {
      data,
      effort,
      facts: {
        pegs: pegsOf(data),
        "jumps that lose": lost,
        "losing first jumps": found.first,
        "jumps after a lost one, at most": deepest,
        columns: data.rows[0].length,
        rows: data.rows.length,
      },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...pegs });
