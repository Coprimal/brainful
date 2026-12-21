import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import { LEVEL, PATH, TEXT } from "../../src/client/types/trail/guide-data.ts";
import { check } from "../../src/core/types/trail-sim.ts";

describe("trail guide data", () => {
  it("is a valid solved trail per the core rules", () => {
    expect(check(LEVEL, PATH)).toEqual({ ok: true });
    expect(PATH).toHaveLength(LEVEL.w * LEVEL.h);
  });

  it("visits the clues 1, 2, 3 in order", () => {
    const order = PATH.map(([x, y]) =>
      LEVEL.clues.find((c) => c.x === x && c.y === y),
    )
      .filter(Boolean)
      .map((c) => c?.n);
    expect(order).toEqual([1, 2, 3]);
  });

  it("moves one cell at a time, so the trace has a steady speed", () => {
    PATH.slice(1).forEach(([x, y], i) => {
      const [px, py] = PATH[i] as [number, number];
      expect(Math.abs(x - px) + Math.abs(y - py)).toBe(1);
    });
  });

  it("says it in one short sentence", () => {
    expect(TEXT).toEqual({
      en: "Connect the numbers in order and fill every cell.",
      vi: "Nối các số theo thứ tự và đi qua mọi ô.",
    });
    expect(checkText(TEXT)).toEqual([]);
  });
});
