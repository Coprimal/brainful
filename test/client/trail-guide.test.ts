import { describe, expect, it } from "vitest";
import { checkScript } from "../../src/client/help/script.ts";
import {
  LEVEL,
  PATH,
  pathAt,
  SCRIPT,
} from "../../src/client/types/trail/guide-data.ts";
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

  it("has one beat per cell, the last showing the whole path", () => {
    expect(SCRIPT).toHaveLength(PATH.length);
    expect(pathAt(SCRIPT.length - 1)).toEqual(PATH);
    expect(checkScript(SCRIPT)).toEqual([]);
  });

  it("uses exactly the two captions", () => {
    const set = new Set(SCRIPT.map((b) => `${b.caption.en}|${b.caption.vi}`));
    expect(set).toEqual(
      new Set([
        "Connect the numbers in order|Nối các số theo thứ tự",
        "Fill every cell|Đi qua mọi ô",
      ]),
    );
  });
});
