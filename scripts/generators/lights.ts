// Makes boards of Lanterns: a picture, and a few taps that are undone to get the
// start. Only on sizes where no other taps lead to the picture. How hard a board
// is comes from the number of taps and from those that first seem to do harm.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  direct,
  exam,
  gainsOf,
  type LightsData,
  plainly,
  unique,
  wrongOf,
} from "../../src/core/types/lights.ts";
import { OFF, ON, reach, replay } from "../../src/core/types/lights-sim.ts";
import { solve } from "../../src/core/types/lights-solve.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards with a picture are like. */
type Shape = {
  sizes: readonly (readonly [w: number, h: number])[];
  taps: Range;
  /** Taps that the player has beyond those needed; undefined: no limit. */
  spare?: number;
  prompt: string;
  /** The effort, so that no two aims overlap. */
  effort: Range;
};

const SHAPES: Readonly<Record<Exclude<Ranked, "easy">, Shape>> = {
  medium: {
    sizes: [
      [5, 4],
      [4, 5],
      [6, 4],
      [4, 6],
    ],
    taps: [4, 6],
    prompt: "Tap the lanterns until the board matches the picture.",
    effort: [400, 799],
  },
  hard: {
    sizes: [
      [6, 6],
      [7, 6],
      [6, 7],
      [7, 7],
    ],
    taps: [8, 14],
    spare: 2,
    prompt:
      "Tap the lanterns until the board matches the picture, within the taps you have.",
    effort: [800, 9999],
  },
};

/** The easy boards: all that end dark, have only plain steps and are whole. */
const EASY_SIZES = [
  [3, 3],
  [4, 3],
  [4, 5],
  [6, 3],
] as const;
const EASY_TAPS = 3;
const EASY_PROMPT = "Switch every lantern off, like the picture.";

/** The share of the picture that is lit. */
const LIT: Range = [0.3, 0.6];

const rowsOf = (w: number, lanterns: readonly boolean[]): string[] =>
  Array.from({ length: lanterns.length / w }, (_, y) =>
    lanterns
      .slice(y * w, (y + 1) * w)
      .map((on) => (on ? ON : OFF))
      .join(""),
  );

/** The board that these taps turn into the picture. */
function boardOf(target: readonly string[], taps: readonly number[]) {
  const [w, h] = [target[0].length, target.length];
  const data = { w, h, start: [...target], target: [...target] };
  // A tap undoes itself.
  return { ...data, start: rowsOf(w, replay(data, taps)) };
}

/** A picture with its left and right side alike. */
function pictureOf(w: number, h: number, next: () => number): string[] {
  const half = Math.ceil(w / 2);
  return Array.from({ length: h }, () => {
    const left = Array.from({ length: half }, () => next() < 0.5);
    return Array.from({ length: w }, (_, x) =>
      left[Math.min(x, w - 1 - x)] ? ON : OFF,
    ).join("");
  });
}

/** Every set of 1 to `most` of the cells from `first` on. */
const setsOf = (cells: number, most: number, first = 0): number[][] =>
  most === 0
    ? []
    : Array.from({ length: cells - first }, (_, k) => first + k).flatMap(
        (i) => [
          [i],
          ...setsOf(cells, most - 1, i + 1).map((set) => [i, ...set]),
        ],
      );

/** Whether the taps reach a lantern in every row and every column. */
function isWhole(w: number, h: number, taps: readonly number[]): boolean {
  const reached = taps.flatMap((i) => reach(w, h, i));
  return (
    new Set(reached.map((i) => i % w)).size === w &&
    new Set(reached.map((i) => Math.floor(i / w))).size === h
  );
}

/** The taps needed, whatever the picture, as the least text of the 8 turns. */
function tapsOf(data: LightsData): string {
  const tapped = Array<boolean>(data.w * data.h).fill(false);
  for (const [x, y] of solve(data) ?? []) tapped[y * data.w + x] = true;
  const rows = rowsOf(data.w, tapped);
  return TURNS.map((turn) => turnRows(rows, turn).join("/"))
    .sort()
    .at(0) as string;
}

/** The taps needed that turn more lanterns wrong than right at the start. */
function harmful(data: LightsData): number {
  const gains = gainsOf(data, wrongOf(data));
  return (solve(data) ?? []).filter(([x, y]) => gains[y * data.w + x] < 0)
    .length;
}

const effortOf = (data: unknown): number => {
  const d = data as LightsData;
  return 100 * (solve(d)?.length ?? 0) + 30 * harmful(d) + d.w * d.h;
};

const same = (data: unknown): string =>
  TURNS.map((turn) => canonical(exam.vary(data, turn, (list) => [...list])))
    .sort()
    .at(0) as string;

/** One of each easy board and its turns. */
function easyBoards(): LightsData[] {
  const boards = EASY_SIZES.flatMap(([w, h]) => {
    const dark = Array<string>(h).fill(OFF.repeat(w));
    return setsOf(w * h, EASY_TAPS)
      .filter((taps) => isWhole(w, h, taps))
      .map((taps) => boardOf(dark, taps));
  }).filter(direct);
  return [...new Map(boards.map((board) => [same(board), board])).values()];
}

const madeOf = (data: LightsData, prompt: string) => ({
  data,
  effort: effortOf(data),
  prompt,
  facts: {
    w: data.w,
    h: data.h,
    taps: solve(data)?.length ?? 0,
    "taps that seem to do harm": harmful(data),
  },
});

export const maker = (): Generator => {
  /** The taps of all boards given out. */
  const given = new Set<string>();
  /** The board, unless another has the same taps. */
  const fresh = (made: ReturnType<typeof madeOf>) => {
    const taps = tapsOf(made.data);
    if (given.has(taps)) return { no: "the taps of another board" };
    given.add(taps);
    return made;
  };
  let easy: LightsData[] | undefined;
  const pool = () => {
    easy ??= easyBoards();
    return easy;
  };
  return {
    make(next, aim) {
      if (aim === "easy") {
        const board = pool()[Math.floor(next() * pool().length)];
        const turn = TURNS[Math.floor(next() * TURNS.length)];
        const data = exam.vary(board, turn, shuffler(next)) as LightsData;
        return fresh(madeOf(data, EASY_PROMPT));
      }
      const { sizes, taps, spare, prompt, effort: window } = SHAPES[aim];
      const [w, h] = sizes[Math.floor(next() * sizes.length)];
      const target = pictureOf(w, h, next);
      const share = target.join("").split(ON).length - 1;
      if (share < LIT[0] * w * h || share > LIT[1] * w * h) {
        return { no: "a dull picture" };
      }
      const count = taps[0] + Math.floor(next() * (taps[1] - taps[0] + 1));
      const cells = shuffler(next)([...Array(w * h).keys()]).slice(0, count);
      if (!isWhole(w, h, cells)) return { no: "an idle row or column" };
      const data: LightsData = {
        ...boardOf(target, cells),
        ...(spare !== undefined && { maxTaps: count + spare }),
      };
      if (unique(data) !== "unique") return { no: "more than one way" };
      if (plainly(data)) return { no: "too plain" };
      const made = madeOf(data, prompt);
      return made.effort < window[0] || made.effort > window[1]
        ? { no: "outside its effort" }
        : fresh(made);
    },
    same,
    known(data) {
      given.add(tapsOf(data as LightsData));
    },
    effortOf,
    pool: () => ({ "easy boards": pool().length }),
  };
};
