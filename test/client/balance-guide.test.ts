import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BANDS,
  BOARD,
  FILLS,
  MARKS,
  RULE_LABEL,
  TAPS,
  TEXT,
} from "../../src/client/types/balance/guide-data.ts";
import { clashes, setCell } from "../../src/client/types/balance/logic.ts";
import {
  type BalanceData,
  check,
  EMPTY,
  levelProblem,
} from "../../src/core/types/balance-sim.ts";
import { unique } from "../../src/core/types/balance-solve.ts";

const DATA: BalanceData = { n: 4, givens: [...BOARD], marks: [...MARKS] };

const solved = () =>
  BOARD.map((row, y) =>
    [...row]
      .map((ch, x) => FILLS.find((f) => f.x === x && f.y === y)?.v ?? ch)
      .join(""),
  );

describe("balance guide data", () => {
  it("is a valid board with one solution, and the fills solve it", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(unique(DATA)).toBe("unique");
    expect(check(DATA, solved())).toEqual({ ok: true });
  });

  it("leaves exactly the filled cells empty", () => {
    const empties = BOARD.flatMap((row, y) =>
      [...row].flatMap((ch, x) => (ch === EMPTY ? [{ x, y }] : [])),
    );
    expect(empties).toEqual(
      [...FILLS]
        .map((f) => ({ x: f.x, y: f.y }))
        .sort((a, b) => a.y - b.y || a.x - b.x),
    );
  });

  it("forces each fill in turn by its own rule alone", () => {
    const bare: BalanceData = { n: 4, givens: [...BOARD] };
    let grid = DATA.givens;
    for (const f of FILLS) {
      const other = f.v === "0" ? "1" : "0";
      const wrong = setCell(DATA, grid, f.y, f.x, other);
      expect(clashes(DATA, wrong).has(`${f.y},${f.x}`)).toBe(true);
      // A mark fill is forced by the mark: without it the other symbol fits.
      if (f.rule === "diff" || f.rule === "same")
        expect(clashes(bare, wrong).size).toBe(0);
      grid = setCell(DATA, grid, f.y, f.x, f.v);
      expect(clashes(DATA, grid).size).toBe(0);
    }
  });

  it("lights the fill's own cell in its band", () => {
    for (const f of FILLS)
      expect(f.cells.some(([x, y]) => x === f.x && y === f.y)).toBe(true);
  });

  it("taps a circle once and a square twice, under that rule's band", () => {
    expect(TAPS).toEqual(["c11", "c11b", "c20", "c20b", "c10", "c21"]);
    expect(BANDS).toEqual([
      { from: 0, to: 1 },
      { from: 2, to: 3 },
      { from: 4, to: 4 },
      { from: 5, to: 5 },
    ]);
  });

  it("says it in one short sentence, and tags each band", () => {
    expect(checkText(TEXT)).toEqual([]);
    for (const l of ["en", "vi"] as const)
      for (const f of FILLS) expect(RULE_LABEL[l][f.rule]).not.toBe("");
  });
});
