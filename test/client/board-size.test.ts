import { describe, expect, it } from "vitest";
import { BOARD_MAX, boardSize, CELL_MAX } from "../../src/client/board/size";

describe("boardSize", () => {
  it("keeps a small grid small", () => {
    const s = boardSize(4, 4, 1000);
    expect(s.cell).toBe(CELL_MAX);
    expect(s.width).toBe(4 * CELL_MAX);
    expect(s.disc).toBe(30);
  });
  it("caps a large grid at the max container width", () => {
    const s = boardSize(9, 9, 1000);
    expect(s.width).toBeLessThanOrEqual(BOARD_MAX);
    expect(s.cell).toBeLessThan(CELL_MAX);
  });
  it("shrinks cells on a narrow screen", () => {
    const s = boardSize(5, 5, 250);
    expect(s.cell).toBe(50);
    expect(boardSize(7, 7, 280).width).toBeLessThanOrEqual(280);
  });
  it("is tall-grid safe and never zero", () => {
    expect(boardSize(3, 9, 1000).cell).toBe(42);
    expect(boardSize(5, 5, 0).cell).toBe(1);
  });
});
