import { describe, expect, it } from "vitest";
import e01 from "../../levels/balance/b-e01.json";
import h01 from "../../levels/balance/b-h01.json";
import m01 from "../../levels/balance/b-m01.json";
import {
  clashes,
  cycle,
  type Grid,
  nextHint,
  setCell,
} from "../../src/client/types/balance/logic.ts";
import {
  type BalanceData,
  check,
  clash,
} from "../../src/core/types/balance-sim.ts";
import { solve } from "../../src/core/types/balance-solve.ts";

const LEVELS = { "b-e01": e01, "b-m01": m01, "b-h01": h01 };

describe("balance cycle", () => {
  it("goes empty, circle, square, empty, and back", () => {
    expect([".", "0", "1"].map((v) => cycle(v))).toEqual(["0", "1", "."]);
    expect([".", "0", "1"].map((v) => cycle(v, -1))).toEqual(["1", ".", "0"]);
  });
});

describe("balance nextHint", () => {
  for (const [id, level] of Object.entries(LEVELS)) {
    it(`solves ${id} from the givens, one hint at a time`, () => {
      const data = level.data as BalanceData;
      let grid: Grid = data.givens;
      // One hint per empty cell, never more.
      for (let i = 0; i < data.n * data.n; i++) {
        const h = nextHint(data, grid);
        if (!h) break;
        grid = setCell(data, grid, h.r, h.c, h.v);
      }
      expect(check(data, grid)).toEqual({ ok: true });
      expect(nextHint(data, grid)).toBeNull();
    });
  }

  it("corrects a wrong symbol before filling an empty cell", () => {
    const data = e01.data as BalanceData;
    const sol = solve(data) as Grid;
    const r = data.givens.map((row) => row.includes(".")).lastIndexOf(true);
    const c = (data.givens[r] as string).lastIndexOf(".");
    const right = (sol[r] as string)[c] as string;
    const grid = setCell(data, data.givens, r, c, right === "0" ? "1" : "0");
    expect(nextHint(data, grid)).toEqual({ r, c, v: right });
  });

  it("picks a cell only one symbol fits first", () => {
    // On the givens of e01 some cells are forced (row 2 is ".00.").
    const data = e01.data as BalanceData;
    const h = nextHint(data, data.givens);
    expect(h).not.toBeNull();
    const zero = setCell(data, data.givens, h?.r ?? 0, h?.c ?? 0, "0");
    const one = setCell(data, data.givens, h?.r ?? 0, h?.c ?? 0, "1");
    const bad = (g: Grid) => clash(data.n, g, data.marks) !== undefined;
    expect(bad(zero) !== bad(one)).toBe(true);
  });
});

describe("balance setCell and clashes", () => {
  const data = e01.data as BalanceData;

  it("never changes a given and returns the same grid for a no-op", () => {
    const g = data.givens;
    expect(setCell(data, g, 0, 0, "0")).toBe(g); // a given square there
    expect(setCell(data, g, 0, 1, ".")).toBe(g); // clear on an empty cell
  });

  it("marks a run of three, an over-count and a broken mark", () => {
    // Row 2 is ".00.": a circle at its start makes a run of three.
    const three = setCell(data, data.givens, 2, 0, "0");
    expect(clashes(data, three)).toEqual(new Set(["2,0", "2,1", "2,2"]));
    // Column 0 holds the given square (0,0); two more squares are three of 4.
    let over = setCell(data, data.givens, 1, 0, "1");
    over = setCell(data, over, 3, 0, "1");
    expect(clashes(data, over)).toEqual(new Set(["0,0", "1,0", "3,0"]));
    // The "=" joins (0,1) and (1,1).
    let mark = setCell(data, data.givens, 1, 0, "0");
    mark = setCell(data, mark, 1, 1, "1");
    expect(clashes(data, mark)).toEqual(new Set(["1,0", "1,1"]));
    expect(clashes(data, data.givens).size).toBe(0);
  });

  it("is empty exactly when core clash finds nothing", () => {
    // Every 4x4 fill of e01's empty cells around a few seeds.
    const n = 4;
    let seen = 0;
    for (let bits = 0; bits < 3 ** 6; bits++) {
      let g: Grid = data.givens;
      let b = bits;
      for (const [r, c] of [
        [0, 1],
        [0, 2],
        [1, 0],
        [1, 1],
        [3, 0],
        [3, 3],
      ] as const) {
        g = setCell(data, g, r, c, [".", "0", "1"][b % 3] as string);
        b = Math.floor(b / 3);
      }
      const core = clash(n, g, data.marks);
      expect(clashes(data, g).size === 0).toBe(core === undefined);
      seen++;
    }
    expect(seen).toBe(729);
  });
});
