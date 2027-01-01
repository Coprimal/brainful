import { describe, expect, it } from "vitest";
import e01 from "../../levels/balance/b-e01.json";
import h01 from "../../levels/balance/b-h01.json";
import type { Level } from "../../src/core/level.ts";
import { direct, unique, verify } from "../../src/core/types/balance.ts";
import { levelProblem } from "../../src/core/types/balance-sim.ts";
import { solve, tries } from "../../src/core/types/balance-solve.ts";

// A valid 6x6 grid: three of each symbol per row and column, no three equal
// side by side.
const VALID = ["001011", "001011", "110100", "001011", "110100", "110100"];
// The same grid with the top row blank: exactly one solution.
const GIVENS = ["......", ...VALID.slice(1)];
// Marks VALID keeps: (1,0)-(2,0) differ, (2,1)-(2,2) differ.
const MARKS = [
  { x: 1, y: 0, side: "r", kind: "x" },
  { x: 2, y: 1, side: "d", kind: "x" },
] as const;
const DATA = { n: 6, givens: GIVENS, marks: MARKS };
const EMPTY6 = Array<string>(6).fill("......");
const EMPTY4 = Array<string>(4).fill("....");
const level = (data: unknown) => ({ data }) as unknown as Level;

describe("balance verify", () => {
  it("accepts a valid grid", () => {
    expect(verify(level(DATA), { grid: VALID })).toEqual({ ok: true });
    expect(verify(level({ n: 6, givens: GIVENS }), { grid: VALID })).toEqual({
      ok: true,
    });
  });

  it("rejects three in a row", () => {
    // Every count is 3, every column alternates, but rows hold three.
    const grid = ["000111", "111000", "000111", "111000", "000111", "111000"];
    const givens = ["0.....", ...EMPTY6.slice(1)];
    expect(verify(level({ n: 6, givens }), { grid }).reason).toBe("three");
  });

  it("rejects a count over n/2", () => {
    // Row 0 holds four 0s, with no three side by side anywhere.
    const grid = ["001001", ...VALID.slice(1)];
    expect(verify(level({ n: 6, givens: GIVENS }), { grid }).reason).toBe(
      "count",
    );
  });

  it("rejects a broken mark", () => {
    // VALID has (1,0) = 0 and (2,0) = 1, so an "=" there breaks.
    const marks = [{ x: 1, y: 0, side: "r", kind: "=" }];
    expect(
      verify(level({ n: 6, givens: GIVENS, marks }), { grid: VALID }).reason,
    ).toBe("mark");
  });

  it("rejects a changed given", () => {
    // VALID with 0 and 1 swapped: valid, but rows 1-5 differ.
    const grid = VALID.map((r) =>
      r.replace(/[01]/g, (d) => (d === "0" ? "1" : "0")),
    );
    expect(verify(level({ n: 6, givens: GIVENS }), { grid }).reason).toBe(
      "givens-changed",
    );
  });

  it("rejects an unfinished grid or one of another size", () => {
    const grid = ["00101.", ...VALID.slice(1)];
    expect(verify(level(DATA), { grid }).reason).toBe("not-full");
    expect(verify(level(DATA), { grid: VALID.slice(0, 4) }).reason).toBe(
      "not-full",
    );
  });

  it("rejects bad levels and submissions", () => {
    expect(verify(level({ n: 6, givens: VALID }), { grid: VALID }).reason).toBe(
      "invalid-level",
    );
    const extra = { ...DATA, marks: [{ ...MARKS[0], extra: 1 }] };
    expect(verify(level(extra), { grid: VALID }).reason).toBe("invalid-level");
    expect(verify(level(DATA), { grid: VALID, extra: 1 }).reason).toBe(
      "invalid-submission",
    );
    expect(
      verify(level(DATA), { grid: ["001012", ...VALID.slice(1)] }).reason,
    ).toBe("invalid-submission");
  });
});

describe("balance levelProblem", () => {
  it("accepts a valid board", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(levelProblem({ n: 4, givens: EMPTY4 })).toBeUndefined();
  });

  it("rejects bad sizes, chars and junk", () => {
    for (const n of [2, 5, 10, "6", undefined])
      expect(levelProblem({ n, givens: EMPTY6 })).toMatch(/n must/);
    expect(levelProblem({ n: 6, givens: EMPTY4 })).toMatch(/givens/);
    expect(
      levelProblem({ n: 6, givens: ["0000000", ...EMPTY6.slice(1)] }),
    ).toMatch(/givens/);
    expect(
      levelProblem({ n: 6, givens: ["2.....", ...EMPTY6.slice(1)] }),
    ).toMatch(/givens/);
    expect(levelProblem(null)).toBeDefined();
  });

  it("rejects bad, out-of-range and duplicate marks", () => {
    const at = (marks: unknown) =>
      levelProblem({ n: 6, givens: EMPTY6, marks });
    expect(at("x")).toBe("bad marks");
    expect(at([{ x: 0, y: 0, side: "l", kind: "=" }])).toBe("bad mark side");
    expect(at([{ x: 0, y: 0, side: "r", kind: "+" }])).toBe("bad mark kind");
    expect(at([{ x: 0.5, y: 0, side: "r", kind: "=" }])).toBe("bad mark");
    expect(at([{ x: 5, y: 0, side: "r", kind: "=" }])).toMatch(/range/);
    expect(at([{ x: 0, y: 5, side: "d", kind: "=" }])).toMatch(/range/);
    expect(at([{ x: -1, y: 0, side: "d", kind: "=" }])).toMatch(/range/);
    expect(
      at([
        { x: 1, y: 2, side: "r", kind: "=" },
        { x: 1, y: 2, side: "r", kind: "x" },
      ]),
    ).toMatch(/one edge/);
    expect(
      at([
        { x: 1, y: 2, side: "r", kind: "=" },
        { x: 1, y: 2, side: "d", kind: "=" },
      ]),
    ).toBeUndefined();
  });

  it("rejects givens that already break a rule", () => {
    const row0 = (row: string, marks?: unknown) =>
      levelProblem({ n: 6, givens: [row, ...EMPTY6.slice(1)], marks });
    expect(row0("000...")).toMatch(/three/);
    expect(row0("00.00.")).toMatch(/count/);
    expect(row0("01....", [{ x: 0, y: 0, side: "r", kind: "=" }])).toMatch(
      /mark/,
    );
  });

  it("rejects a full board", () => {
    expect(levelProblem({ n: 6, givens: VALID })).toMatch(/full/);
  });
});

describe("balance solver", () => {
  it("tells unique from multiple and none", () => {
    expect(unique(DATA)).toBe("unique");
    expect(unique({ n: 4, givens: EMPTY4 })).toBe("multiple");
    expect(unique({ n: 8, givens: Array(8).fill("........") })).toBe(
      "multiple",
    );
    // Two "=" marks force (0,0), (1,0) and (2,0) equal: three in a row.
    const three = {
      n: 4,
      givens: ["0...", ...EMPTY4.slice(1)],
      marks: [
        { x: 0, y: 0, side: "r", kind: "=" },
        { x: 1, y: 0, side: "r", kind: "=" },
      ],
    };
    // Column 0 forces (0,2) = (0,3) = 1, but an "x" mark says they differ.
    const count = {
      n: 4,
      givens: ["0...", "0...", "....", "...."],
      marks: [{ x: 0, y: 2, side: "d", kind: "x" }],
    };
    for (const none of [three, count]) {
      expect(levelProblem(none)).toBeUndefined();
      expect(unique(none)).toBe("none");
    }
  });

  it("is direct when single cells fill the grid", () => {
    expect(direct(e01.data)).toBe(true);
    // One solution, but it takes trying a symbol.
    expect(unique(h01.data)).toBe("unique");
    expect(direct(h01.data)).toBe(false);
    expect(direct({ n: 4, givens: EMPTY4 })).toBe(false);
  });

  it("counts the symbols that have to be tried", () => {
    type Data = Parameters<typeof tries>[0];
    expect(tries(e01.data as Data)).toBe(0);
    expect(tries(h01.data as Data)).toBe(1);
    expect(tries({ n: 4, givens: EMPTY4 })).toBe(Number.POSITIVE_INFINITY);
  });

  it("solves to the one solution, or null", () => {
    expect(solve(DATA)).toEqual(VALID);
    expect(
      solve({ n: 4, givens: ["00..", "00..", "....", "...."], marks: [] }),
    ).toEqual(["0011", "0011", "1100", "1100"]);
    expect(solve({ n: 6, givens: VALID })).toBeNull();
  });
});
