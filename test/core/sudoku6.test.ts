import { describe, expect, it } from "vitest";
import e01 from "../../levels/sudoku6/s-e01.json";
import type { Level } from "../../src/core/level.ts";
import { direct, unique, verify } from "../../src/core/types/sudoku6.ts";
import { levelProblem } from "../../src/core/types/sudoku6-sim.ts";
import { ladder, solve } from "../../src/core/types/sudoku6-solve.ts";

// A valid 6x6 grid (boxes 2 rows x 3 columns).
const VALID = ["123456", "456123", "231564", "564231", "312645", "645312"];
// The same grid with the top row blank: exactly one solution.
const GIVENS = ["......", ...VALID.slice(1)];
const level = (data: unknown) => ({ data }) as unknown as Level;
const withRow0 = (row: string) => [row, ...VALID.slice(1)];

describe("sudoku6 verify", () => {
  it("accepts a valid grid", () => {
    expect(verify(level({ givens: GIVENS }), { grid: VALID })).toEqual({
      ok: true,
    });
  });

  it("rejects a box clash", () => {
    // A cyclic Latin square: rows and columns are fine, boxes clash.
    const grid = ["123456", "234561", "345612", "456123", "561234", "612345"];
    const givens = ["1.....", ".....1", "......", "......", "......", "......"];
    expect(verify(level({ givens }), { grid }).reason).toBe("box");
  });

  it("rejects a row clash", () => {
    const grid = withRow0("113456");
    expect(verify(level({ givens: GIVENS }), { grid }).reason).toBe("row");
  });

  it("rejects a column clash", () => {
    // Swapping two cells inside the row keeps the row and box sets.
    const grid = withRow0("213456");
    expect(verify(level({ givens: GIVENS }), { grid }).reason).toBe("col");
  });

  it("rejects a changed given", () => {
    // VALID with digits 1 and 2 swapped: valid, but rows 1-5 differ.
    const grid = VALID.map((r) =>
      r.replace(/[12]/g, (d) => (d === "1" ? "2" : "1")),
    );
    expect(verify(level({ givens: GIVENS }), { grid }).reason).toBe(
      "givens-changed",
    );
  });

  it("rejects an unfinished grid", () => {
    const grid = withRow0("12345.");
    expect(verify(level({ givens: GIVENS }), { grid }).reason).toBe("not-full");
  });

  it("rejects bad levels and submissions", () => {
    expect(verify(level({ givens: VALID }), { grid: VALID }).reason).toBe(
      "invalid-level",
    );
    expect(
      verify(level({ givens: GIVENS }), { grid: VALID, extra: 1 }).reason,
    ).toBe("invalid-submission");
  });
});

describe("sudoku6 levelProblem", () => {
  it("accepts a valid board", () => {
    expect(levelProblem({ givens: GIVENS })).toBeUndefined();
  });

  it("rejects bad chars, bad sizes and junk", () => {
    expect(
      levelProblem({ givens: ["12345x", ...GIVENS.slice(1)] }),
    ).toBeDefined();
    expect(
      levelProblem({ givens: ["0.....", ...GIVENS.slice(1)] }),
    ).toBeDefined();
    expect(
      levelProblem({ givens: ["1234567", ...GIVENS.slice(1)] }),
    ).toBeDefined();
    expect(levelProblem({ givens: GIVENS.slice(1) })).toBeDefined();
    expect(levelProblem(null)).toBeDefined();
  });

  it("rejects clashing givens", () => {
    const givens = ["11....", "......", "......", "......", "......", "......"];
    expect(levelProblem({ givens })).toMatch(/row/);
  });

  it("rejects a full board", () => {
    expect(levelProblem({ givens: VALID })).toMatch(/full/);
  });
});

describe("sudoku6 solver", () => {
  it("tells unique from multiple and none", () => {
    expect(unique({ givens: GIVENS })).toBe("unique");
    expect(unique({ givens: Array(6).fill("......") })).toBe("multiple");
    // (0,5) must be 6, but column 5 already has a 6.
    const none = ["12345.", "......", ".....6", "......", "......", "......"];
    expect(levelProblem({ givens: none })).toBeUndefined();
    expect(unique({ givens: none })).toBe("none");
  });

  it("solves to the one solution, or null", () => {
    expect(solve({ givens: GIVENS })).toEqual(VALID);
    const none = ["12345.", "......", ".....6", "......", "......", "......"];
    expect(solve({ givens: none })).toBeNull();
    expect(solve({ givens: VALID })).toBeNull();
  });
});

describe("sudoku6 direct", () => {
  it("calls the hand-made easy board direct", () => {
    expect(direct(e01.data)).toBe(true);
  });

  it("needs 18 givens, however plain the steps are", () => {
    // s-e01 with three givens less, then with one more taken away.
    const rest = [".24.53", "....4.", "2513.4", "4.651."];
    const at18 = { givens: ["5.....", ".421..", ...rest] };
    const at17 = { givens: ["5.....", "..21..", ...rest] };
    expect([at18, at17].map((d) => ladder(d, 2).finished)).toEqual([
      true,
      true,
    ]);
    expect([at18, at17].map(direct)).toEqual([true, false]);
  });

  it("allows no scan of a row or column", () => {
    // 19 givens, and no box has a digit with one place left. The 6 of the top
    // row does: column 1 has its 6, so it goes in column 5.
    const givens = [".542.3", "...5.4", "..2..6", "6....2", "...431", "413625"];
    expect(ladder({ givens }, 2)).toEqual({ finished: false, steps: [] });
    const { finished, steps } = ladder({ givens }, 3);
    expect(finished).toBe(true);
    expect(steps[0]).toEqual({ kind: 3, open: 1 });
    expect(direct({ givens })).toBe(false);
  });
});
