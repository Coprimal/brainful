import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BANDS,
  BOARD,
  FILLS,
  TAPS,
  TEXT,
  UNIT_LABEL,
} from "../../src/client/types/sudoku6/guide-data.ts";
import {
  boxOf,
  check,
  EMPTY,
  levelProblem,
  SIZE,
} from "../../src/core/types/sudoku6-sim.ts";

const empties = () => {
  const out: { x: number; y: number }[] = [];
  BOARD.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === EMPTY) out.push({ x, y });
    });
  });
  return out;
};

const solved = () =>
  BOARD.map((row, y) =>
    [...row]
      .map((ch, x) => FILLS.find((f) => f.x === x && f.y === y)?.d ?? ch)
      .join(""),
  );

describe("sudoku6 guide data", () => {
  it("is a valid board, and filling the three cells solves it", () => {
    expect(levelProblem({ givens: [...BOARD] })).toBeUndefined();
    expect(check({ givens: [...BOARD] }, solved())).toEqual({ ok: true });
  });

  it("leaves exactly the three filled cells empty", () => {
    expect(empties()).toHaveLength(3);
    for (const f of FILLS) expect(BOARD[f.y]?.[f.x]).toBe(EMPTY);
  });

  it("fills the only empty cell of a row, then a column, then a box", () => {
    expect(FILLS.map((f) => f.unit)).toEqual(["row", "col", "box"]);
    for (const f of FILLS) {
      const same = (e: { x: number; y: number }) =>
        f.unit === "row"
          ? e.y === f.y
          : f.unit === "col"
            ? e.x === f.x
            : boxOf(e.y, e.x) === boxOf(f.y, f.x);
      expect(empties().filter(same)).toEqual([{ x: f.x, y: f.y }]);
    }
  });

  it("puts the one digit its unit is missing", () => {
    for (const f of FILLS) {
      const unit: string[] = [];
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const ch = BOARD[y]?.[x] ?? EMPTY;
          const inside =
            f.unit === "row"
              ? y === f.y
              : f.unit === "col"
                ? x === f.x
                : boxOf(y, x) === boxOf(f.y, f.x);
          if (inside && ch !== EMPTY) unit.push(ch);
        }
      const missing = ["1", "2", "3", "4", "5", "6"].filter(
        (d) => !unit.includes(d),
      );
      expect(missing).toEqual([f.d]);
    }
  });

  it("taps a cell, then its digit, under that unit's band", () => {
    expect(TAPS).toEqual(["c10", "k1", "c43", "k5", "c25", "k3"]);
    expect(BANDS).toEqual([
      { from: 0, to: 1 },
      { from: 2, to: 3 },
      { from: 4, to: 5 },
    ]);
  });

  it("says it in one short sentence, and tags each band", () => {
    expect(checkText(TEXT)).toEqual([]);
    for (const l of ["en", "vi"] as const)
      for (const f of FILLS) expect(UNIT_LABEL[l][f.unit]).not.toBe("");
  });
});
