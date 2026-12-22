import { describe, expect, it } from "vitest";
import e01 from "../../levels/slide/d-e01.json";
import h01 from "../../levels/slide/d-h01.json";
import m01 from "../../levels/slide/d-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  ENDS_SOLVED,
  RULES,
  TEXT,
  TURNS,
} from "../../src/client/types/slide/guide-data.ts";
import {
  boardAfter,
  createHints,
  reviewMoves,
  runBy,
  runTo,
  type Turn,
  widthOf,
} from "../../src/client/types/slide/logic.ts";
import {
  boardOf,
  check,
  isSolved,
  MAX_MOVES,
} from "../../src/core/types/slide-sim.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data] as const);

describe("slide runs", () => {
  // 1 2 3 / 4 _ 5 / 7 8 6
  const board = [1, 2, 3, 4, 0, 5, 7, 8, 6];

  it("take every tile from the gap to the tapped one", () => {
    expect(runTo(board, 3, 5)).toEqual([5]);
    expect(runTo(board, 3, 4)).toEqual([]);
    expect(runTo(board, 3, 0)).toEqual([]);
    const row = boardAfter(board, 3, [5]);
    expect(runTo(row, 3, 3)).toEqual([5, 4]);
    expect(runTo(row, 3, 8)).toEqual([6]);
    const column = boardAfter(row, 3, [6]);
    expect(runTo(column, 3, 2)).toEqual([6, 3]);
  });

  it("slide the way the arrow points", () => {
    expect(runBy(board, 3, "L")).toEqual([5]);
    expect(runBy(board, 3, "U")).toEqual([8]);
    expect(runBy(boardAfter(board, 3, [5]), 3, "L")).toEqual([]);
  });
});

describe("slide hints", () => {
  it.each(LEVELS)(
    "%s: end solved, from the start and from a wrong state",
    (_id, data) => {
      const w = widthOf(data);
      const wrong: Turn[] = [];
      for (const dir of [..."LDRDLURULDDR"] as ("L" | "D" | "R" | "U")[])
        wrong.push(runBy(boardAfter(boardOf(data), w, wrong.flat()), w, dir));
      for (const from of [[], wrong]) {
        const hints = createHints(data);
        let turns: readonly Turn[] = from;
        let n = 0;
        while (!check(data, turns.flat()).ok) {
          turns = hints.next(turns);
          // Each hint settles one more tile, so they always come to an end.
          expect(++n).toBeLessThanOrEqual(boardOf(data).length - 1);
        }
        expect(n).toBeGreaterThan(1);
      }
    },
  );

  it("start over when the moves run out", () => {
    const there = Array.from({ length: MAX_MOVES - 100 }, () => [8]);
    const [turn, ...rest] = createHints(e01.data).next(there);
    expect(rest).toEqual([]);
    expect(turn?.length).toBeGreaterThan(0);
  });
});

describe("slide review", () => {
  it("shows only moves that put the tiles in order", () => {
    const moves = createHints(e01.data).next([]).flat();
    expect(reviewMoves(e01.data, { moves })).toEqual([]);
    const all = [7, 4, 1, 2, 5, 6];
    expect(isSolved(boardAfter(boardOf(e01.data), 3, all))).toBe(true);
    expect(reviewMoves(e01.data, { moves: all })).toEqual(all);
    for (const s of [null, "x", { moves: "741256" }])
      expect(reviewMoves(e01.data, s)).toEqual([]);
  });
});

describe("slide guide data", () => {
  it("is a legal play that ends solved", () => {
    for (const turn of TURNS) expect(turn.length).toBeGreaterThan(0);
    expect(TURNS.some((turn) => turn.length > 1)).toBe(true);
    expect(ENDS_SOLVED).toBe(true);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
