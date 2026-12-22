import { describe, expect, it } from "vitest";
import e01 from "../../levels/sudoku6/s-e01.json";
import h01 from "../../levels/sudoku6/s-h01.json";
import m01 from "../../levels/sudoku6/s-m01.json";
import { type Grid, setCell } from "../../src/client/board/digits.ts";
import { clashes, nextHint } from "../../src/client/types/sudoku6/logic.ts";
import { check, type Sudoku6Data } from "../../src/core/types/sudoku6-sim.ts";
import { solve } from "../../src/core/types/sudoku6-solve.ts";

const LEVELS = { "s-e01": e01, "s-m01": m01, "s-h01": h01 };

describe("sudoku6 nextHint", () => {
  for (const [id, level] of Object.entries(LEVELS)) {
    it(`solves ${id} from the givens, one hint at a time`, () => {
      const data = level.data as Sudoku6Data;
      let grid: Grid = data.givens;
      // One hint per empty cell, never more.
      for (let i = 0; i < 36; i++) {
        const h = nextHint(data, grid);
        if (!h) break;
        grid = setCell(data, grid, h.r, h.c, h.d);
      }
      expect(check(data, grid)).toEqual({ ok: true });
      expect(nextHint(data, grid)).toBeNull();
    });
  }

  it("corrects a wrong digit before filling an empty cell", () => {
    const data = e01.data as Sudoku6Data;
    const sol = solve(data) as Grid;
    // The last empty cell of the givens gets a wrong digit, so empty cells
    // come before it row by row.
    const r = data.givens.map((row) => row.includes(".")).lastIndexOf(true);
    const c = (data.givens[r] as string).lastIndexOf(".");
    const right = (sol[r] as string)[c] as string;
    const wrong = right === "1" ? "2" : "1";
    const grid = setCell(data, data.givens, r, c, wrong);
    expect(nextHint(data, grid)).toEqual({ r, c, d: right });
  });
});

describe("sudoku6 setCell and clashes", () => {
  const data = e01.data as Sudoku6Data;

  it("never changes a given and returns the same grid for a no-op", () => {
    const g = data.givens;
    expect(setCell(data, g, 0, 0, "1")).toBe(g); // "5" is given there
    expect(setCell(data, g, 0, 1, ".")).toBe(g); // erase on an empty cell
  });

  it("marks every cell of a clash, and only those", () => {
    // A 5 in (0, 1) meets the given 5 of its row (0, 0) and of its column (4, 1).
    const g = setCell(data, data.givens, 0, 1, "5");
    expect(clashes(g)).toEqual(new Set(["0,0", "0,1", "4,1"]));
    expect(clashes(data.givens).size).toBe(0);
  });
});
