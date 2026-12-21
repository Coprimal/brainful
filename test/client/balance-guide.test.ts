import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BANDS,
  ROWS,
  RULE_TEXT,
  type RuleRow,
  TAPS,
  TEXT,
} from "../../src/client/types/balance/guide-data.ts";

/** Whether a full strip keeps its row's rule. */
function keeps(row: RuleRow, s: string): boolean {
  switch (row.rule) {
    case "count":
      return [...s].filter((c) => c === "0").length === s.length / 2;
    case "three":
      return !/000|111/.test(s);
    case "same":
    case "diff": {
      const m = row.mark;
      if (!m) return false;
      const same = s[m.x] === s[m.x + 1];
      return row.rule === "same" ? same : !same;
    }
  }
}

const fill = (row: RuleRow, v: string) => row.cells.replace(".", v);

describe("balance guide data", () => {
  it("has one empty cell per strip, and the right fill keeps the rule", () => {
    for (const row of ROWS) {
      expect([...row.cells].filter((c) => c === ".")).toHaveLength(1);
      expect(keeps(row, fill(row, row.v))).toBe(true);
    }
  });

  it("forces each fill: the other symbol breaks that row's rule", () => {
    for (const row of ROWS)
      expect(keeps(row, fill(row, row.v === "0" ? "1" : "0"))).toBe(false);
  });

  it("shows each strip rule alone: the wrong fill keeps the other line rules", () => {
    for (const row of ROWS) {
      const wrong = fill(row, row.v === "0" ? "1" : "0");
      if (row.rule !== "three") expect(/000|111/.test(wrong)).toBe(false);
      // The "three" strip is a piece of a line, too short to count.
      if (row.rule === "three") expect(wrong.length).toBeLessThan(4);
    }
  });

  it("covers each rule once, marks only on the mark rows", () => {
    expect(new Set(ROWS.map((r) => r.rule)).size).toBe(4);
    for (const row of ROWS)
      expect("mark" in row).toBe(row.rule === "same" || row.rule === "diff");
  });

  it("taps a circle once and a square twice, under that row's band", () => {
    expect(TAPS).toEqual(["r0", "r1", "r1b", "r2", "r3", "r3b"]);
    expect(BANDS).toEqual([
      { from: 0, to: 0 },
      { from: 1, to: 2 },
      { from: 3, to: 3 },
      { from: 4, to: 5 },
    ]);
  });

  it("says how to play in one short sentence, and words every rule", () => {
    expect(checkText(TEXT)).toEqual([]);
    for (const l of ["en", "vi"] as const)
      for (const row of ROWS) expect(RULE_TEXT[l][row.rule]).not.toBe("");
  });
});
