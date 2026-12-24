import { describe, expect, it } from "vitest";
import easy from "../../levels/beam/bm-e01.json" with { type: "json" };
import hard from "../../levels/beam/bm-h01.json" with { type: "json" };
import medium from "../../levels/beam/bm-m01.json" with { type: "json" };
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DATA,
  FRAMES,
  RULES,
  TEXT,
} from "../../src/client/types/beam/guide-data.ts";
import {
  nextHint,
  pillarFrom,
  withTurn,
} from "../../src/client/types/beam/logic.ts";
import {
  type Board,
  check,
  isSolved,
  levelProblem,
  parseBoard,
  type Setting,
  startOf,
} from "../../src/core/types/beam-sim.ts";

const LEVELS = [easy, medium, hard].map((l) => [l.id, l] as const);

describe("beam hints", () => {
  it.each(LEVELS)("%s: end in turns verify accepts", (_id, level) => {
    const board = parseBoard(level.data) as Board;
    const start = startOf(board);
    const others = [0, 1, 2, 3].map((q) => start.map(() => q));
    for (const from of [start, ...others]) {
      let setting: Setting = from;
      let turns = 0;
      for (
        let hint = nextHint(board, setting);
        hint;
        hint = nextHint(board, setting)
      ) {
        setting = withTurn(setting, hint.pillar, hint.q);
        expect(++turns).toBeLessThanOrEqual(setting.length);
      }
      expect(check(board, setting)).toEqual({ ok: true });
    }
  });
});

describe("beam arrow keys", () => {
  it.each(LEVELS)("%s: lead to every pillar", (_id, level) => {
    const board = parseBoard(level.data) as Board;
    board.pillars.forEach((_, from) => {
      const met = new Set([from]);
      for (const at of met)
        for (const dir of ["U", "D", "L", "R"] as const)
          met.add(pillarFrom(board, at, dir));
      expect(met.size).toBe(board.pillars.length);
    });
  });
});

describe("beam guide data", () => {
  it("is a play that ends solved, only at its end", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(FRAMES.map((f) => isSolved(BOARD, f.setting))).toEqual(
      FRAMES.map((f) => f.solved === true),
    );
    expect(FRAMES.at(-1)?.solved).toBe(true);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
