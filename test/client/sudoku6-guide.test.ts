import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOX,
  FILLS,
  TAPS,
  TEXT,
} from "../../src/client/types/sudoku6/guide-data.ts";

describe("sudoku6 guide data", () => {
  it("completes the box with 1 to 6, once each", () => {
    const cells = BOX.join("").split("");
    for (const f of FILLS) {
      expect(BOX[f.y]?.[f.x]).toBe(".");
      cells[f.y * 3 + f.x] = f.d;
    }
    expect([...cells].sort().join("")).toBe("123456");
  });

  it("taps a cell, then its digit", () => {
    expect(TAPS).toEqual(["c10", "k2", "c21", "k6"]);
  });

  it("says it in one short sentence", () => {
    expect(TEXT).toEqual({
      en: "Fill each row, column and box with 1 to 6.",
      vi: "Điền 1 đến 6 vào mỗi hàng, cột và khối.",
    });
    expect(checkText(TEXT)).toEqual([]);
  });
});
