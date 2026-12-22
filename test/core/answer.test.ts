import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/answer.ts";
import { lettersInOrder } from "../../src/core/types/answer-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const PLAIN = {
  lines: ["A + A = 8", "A × B = 24", "B + 2 × A = ?"],
  answer: "14",
};
const RING = {
  lines: ["A + B = 11", "B + C = 15", "A + C = 12", "A + B + C = ?"],
  answer: "19",
};
const data = (lines: string[], answer = "14") => ({ lines, answer });

describe("answer verify", () => {
  it("accepts the solution, also with spaces around it, and no other", () => {
    const ok = (answer: unknown) => verify(level(PLAIN), { answer }).ok;
    expect(verify(level(PLAIN), solution(PLAIN))).toEqual({ ok: true });
    expect(ok("  14 ")).toBe(true);
    for (const no of ["", "15", "014", "14.0", "1 4", 14, "1".repeat(21)])
      expect(ok(no)).toBe(false);
  });
});

describe("answer levels", () => {
  it("refuses any other character, a broken line and a bad answer", () => {
    const refused = (d: unknown) => !schema.safeParse(d).success;
    expect(refused(PLAIN)).toBe(false);
    for (const line of [
      "A + <b> = 8",
      "A + G = 8",
      "A plus A = 8",
      "A + = 8",
      "A + A",
      "(A + A = 8",
      "A A = 8",
      "A = ? + 8",
      "3 + 5 = 8",
    ])
      expect(refused(data([line, "A + 6 = ?"])), line).toBe(true);
    // A letter that no clue gives, and a last line that does not ask.
    expect(refused(data(["A + A = 8", "A + B = ?"]))).toBe(true);
    expect(refused(data(["A + A = 8", "A + 6 = 10"]))).toBe(true);
    for (const answer of ["7", "014", "1234567", "-14", ""])
      expect(refused({ ...PLAIN, answer })).toBe(true);
  });

  it("proves that the lines give the stored number, and only that one", () => {
    expect(unique(PLAIN)).toBe("unique");
    expect(unique(RING)).toBe("unique");
    expect(unique({ ...PLAIN, answer: "15" })).toBe("none");
    expect(unique(data(["A + A = 7", "A + 10 = ?"]))).toBe("none");
    expect(unique(data(["A + B = 7", "A + B + 7 = ?"]))).toBe("multiple");
    // Every number a player may use is tried, fractions on the way included.
    expect(unique(data(["A - B = 98", "A + B = ?"], "98"))).toBe("multiple");
    expect(unique(data(["A - B = 99", "A + B = ?"], "99"))).toBe("unique");
    expect(unique(data(["A ÷ 2 × 2 = 7", "A + 7 = ?"]))).toBe("unique");
    expect(unique(data(["A ÷ B = 100", "A + B = ?"], "101"))).toBe("none");
    // Three open letters at once: more than its budget.
    expect(
      unique(data(["A + B + C + D = 396", "A + B + C + D = ?"], "396")),
    ).toBe("unknown");
  });

  it("knows the levels that take one line at a time", () => {
    expect(direct(PLAIN)).toBe(true);
    expect(direct(RING)).toBe(false);
    expect(lettersInOrder(PLAIN)).toEqual([
      ["A", 4],
      ["B", 6],
    ]);
  });
});
