// Makes boards of Turning Blocks: a random goal, and a start at the wanted
// number of turns from it, found by searching every arrangement from the goal.
import type { Ranked } from "../../src/core/level.ts";
import type { Move, PictureData, State } from "../../src/core/picture.ts";
import { direct } from "../../src/core/types/twist.ts";
import { blockOf, boardOf } from "../../src/core/types/twist-sim.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  /** The side of the square and its number of colors. */
  kinds: readonly (readonly [side: number, colors: number])[];
  turns: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    kinds: [
      [3, 2],
      [3, 3],
    ],
    turns: [1, 1],
  },
  medium: {
    kinds: [
      [3, 3],
      [4, 2],
    ],
    turns: [2, 2],
  },
  // The longest ways are left out besides, see LONGEST_SHARE.
  hard: {
    kinds: [
      [3, 3],
      [4, 2],
    ],
    turns: [3, 12],
  },
};

/** The efforts of each aim, set around the hand-made levels. */
const EFFORTS: Readonly<Record<Ranked, Range>> = {
  easy: [0, 450],
  medium: [700, 950],
  hard: [1_000, 9_999],
};

/** No hard board is among this share of the arrangements that are farthest from
 * its goal: they are kept for a band above hard. */
const LONGEST_SHARE = 0.05;

const PER_TURN = 300;
const PER_FLAT = 100;
const PER_COLOR = 50;

let last: { goal: State; far: Map<State, number> } | undefined;

/** Every arrangement's fewest turns to the goal; a goal asked for twice in a
 * row is searched once. */
function search(data: PictureData) {
  const b = boardOf(data);
  if (last?.goal === b.goal) return { b, far: last.far };
  const far = new Map<State, number>([[b.goal, 0]]);
  for (const [s, turns] of far) {
    for (const move of b.moves) {
      // Every turn can be taken back, so this is the way to the goal too.
      const to = b.after(s, move);
      if (!far.has(to)) far.set(to, turns + 1);
    }
  }
  last = { goal: b.goal, far };
  return { b, far };
}

type Study = {
  turns: number;
  /** Of a shortest way, the turns that put no more cells right: the fewest of
   * any such way. */
  flat: number;
};

function study(data: PictureData): Study {
  const { b, far } = search(data);
  const right = (s: State) => [...s].filter((c, i) => c === b.goal[i]).length;
  const known = new Map<State, number>();
  const flat = (s: State): number => {
    if (s === b.goal) return 0;
    let least = known.get(s);
    if (least !== undefined) return least;
    least = Number.POSITIVE_INFINITY;
    for (const move of b.moves) {
      const to = b.after(s, move);
      if (far.get(to) !== (far.get(s) as number) - 1) continue;
      least = Math.min(least, flat(to) + (right(to) > right(s) ? 0 : 1));
    }
    known.set(s, least);
    return least;
  };
  return { turns: far.get(b.start) as number, flat: flat(b.start) };
}

const colorsOf = (data: PictureData) => new Set(data.rows.join("")).size;

const scoreOf = (data: PictureData, { turns, flat }: Study): number =>
  PER_TURN * turns + PER_FLAT * flat + PER_COLOR * colorsOf(data);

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

const blockName = (move: Move) => move.slice(0, 2);

/** Whether two blocks have a cell in common. */
const overlap = (n: number, [a, b]: string[]) =>
  a !== b && blockOf(n, a).some((cell) => blockOf(n, b).includes(cell));

/** Whether a shortest way of two turns is one of blocks that cross, which do
 * not work in the other order. */
function crossed(data: PictureData): boolean {
  const { b, far } = search(data);
  let ways = 0;
  for (const first of b.moves) {
    const mid = b.after(b.start, first);
    if (far.get(mid) !== 1) continue;
    for (const second of b.moves) {
      if (b.after(mid, second) !== b.goal) continue;
      const other = b.after(b.after(b.start, second), first);
      if (
        !overlap(b.n, [blockName(first), blockName(second)]) ||
        other === b.goal
      ) {
        return false;
      }
      ways++;
    }
  }
  return ways > 0;
}

/** Whether every shortest way turns a block again after others. */
function again(data: PictureData): boolean {
  const { b, far } = search(data);
  const dead = new Set<string>();
  /** Whether the goal is reached without coming back to a block. */
  const once = (s: State, used: string, at: string): boolean => {
    if (s === b.goal) return true;
    const key = `${s} ${used} ${at}`;
    if (dead.has(key)) return false;
    for (const move of b.moves) {
      const block = blockName(move);
      if (block !== at && used.includes(block)) continue;
      const to = b.after(s, move);
      if (far.get(to) !== (far.get(s) as number) - 1) continue;
      const taken =
        block === at ? used : [...used.split(","), block].sort().join();
      if (once(to, taken, block)) return true;
    }
    dead.add(key);
    return false;
  };
  return !once(b.start, "", "");
}

/** Whether a row or a column is left alone by every shortest way: the play
 * then stays in a part of the board. */
function idle(data: PictureData): boolean {
  const { b, far } = search(data);
  const used = new Set<number>();
  const states = new Set([b.start]);
  for (const s of states) {
    for (const move of b.moves) {
      const to = b.after(s, move);
      if (far.get(to) !== (far.get(s) as number) - 1) continue;
      states.add(to);
      for (const cell of blockOf(b.n, blockName(move))) used.add(cell);
    }
  }
  const side = Array.from({ length: b.n }, (_, i) => i);
  return side.some(
    (i) =>
      side.every((x) => !used.has(i * b.n + x)) ||
      side.every((y) => !used.has(y * b.n + i)),
  );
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

const twist: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const [side, colors] = pick(next, shape.kinds);
    const goal = goalOf(next, side, colors);
    const { far } = search({ rows: goal, goal });
    const distances = [...far.values()];
    const [least, most] = shape.turns;
    // The farthest number of turns that is not among the longest ones.
    let top = Math.max(...distances);
    while (
      distances.filter((d) => d >= top).length <=
      LONGEST_SHARE * distances.length
    ) {
      top--;
    }
    const wanted = between(next, [least, Math.max(least, Math.min(most, top))]);
    const starts = [...far].filter(([, turns]) => turns === wanted);
    if (starts.length === 0) return { no: "no start that far" };
    const [start] = pick(next, starts);
    const data = { rows: rowsOf(start, side), goal };
    if (aim === "easy" && !direct(data)) return { no: "not easy" };
    if (aim === "medium" && !crossed(data)) {
      return { no: "the order does not matter" };
    }
    const found = study(data);
    if (aim === "hard" && found.flat === 0) {
      return { no: "every good turn puts more right" };
    }
    if (aim === "hard" && !again(data)) return { no: "no block turned again" };
    if (aim === "hard" && idle(data)) return { no: "a line is left alone" };
    const effort = scoreOf(data, found);
    const [low, high] = EFFORTS[aim];
    if (effort < low || effort > high) return { no: "effort off the aim" };
    return {
      data,
      effort,
      facts: {
        side,
        colors,
        turns: found.turns,
        "turns that put no more right": found.flat,
      },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...twist });
