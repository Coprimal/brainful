import { describe, expect, it } from "vitest";
import {
  mixStyle,
  pathMix,
  SHEEN_CELLS,
  sheenDash,
  TAIL_SLACK,
  tailPoint,
} from "../../src/client/board/pathStyle.ts";

describe("path colour by step", () => {
  it("runs from the start colour to the end colour over the board", () => {
    expect(pathMix(0, 15)).toBe(0);
    expect(pathMix(15, 15)).toBe(100);
    expect(pathMix(7.5, 15)).toBe(50);
  });

  it("clamps out-of-range steps and survives a one-cell board", () => {
    expect(pathMix(-2, 10)).toBe(0);
    expect(pathMix(99, 10)).toBe(100);
    expect(pathMix(0, 0)).toBe(0);
    expect(pathMix(1, Number.NaN)).toBe(0);
  });

  it("sets the --bf-mix custom property", () => {
    expect(mixStyle(5, 10)).toEqual({ "--bf-mix": "50%" });
  });
});

describe("solve sheen dash", () => {
  it("starts hidden before the first cell and ends past the last", () => {
    const d = sheenDash(15);
    expect(d.from).toBeGreaterThan(SHEEN_CELLS);
    expect(d.to).toBeLessThan(-15);
    const [dash, gap] = d.dasharray.split(" ").map(Number);
    expect(dash).toBe(SHEEN_CELLS);
    // Only one dash is ever on the path.
    expect(gap).toBeGreaterThan(15);
  });
});

describe("live drag tail", () => {
  const open = () => true;
  const only =
    (...ok: [number, number][]) =>
    (c: [number, number]) =>
      ok.some((o) => o[0] === c[0] && o[1] === c[1]);

  it("follows the finger on the line of travel from the head centre", () => {
    expect(tailPoint([1, 1], { x: 1.9, y: 1.6 }, open, [0, 1])).toEqual({
      x: 1.9,
      y: 1.5,
    });
    expect(tailPoint([1, 1], { x: 1.6, y: 1.1 }, open, [1, 0])).toEqual({
      x: 1.5,
      y: 1.1,
    });
  });

  it("shows no tail for a press near the centre of the first cell", () => {
    expect(tailPoint([1, 1], { x: 1.7, y: 1.6 }, open)).toEqual({
      x: 1.5,
      y: 1.5,
    });
  });

  it("is clamped to one cell", () => {
    expect(tailPoint([1, 1], { x: 4, y: 1.5 }, open)).toEqual({
      x: 2.5,
      y: 1.5,
    });
    expect(tailPoint([1, 1], { x: 1.5, y: -3 }, open)).toEqual({
      x: 1.5,
      y: 0.5,
    });
  });

  it("stays on the head when the way is closed", () => {
    expect(tailPoint([1, 1], { x: 2.2, y: 1.5 }, () => false)).toEqual({
      x: 1.5,
      y: 1.5,
    });
  });

  it("tries the other axis when the dominant one is closed", () => {
    expect(tailPoint([1, 1], { x: 2.2, y: 2.1 }, only([1, 2]), [0, 1])).toEqual(
      { x: 1.5, y: 2.1 },
    );
  });

  it("goes back toward the previous cell (the last step shrinks)", () => {
    // Head (2, 1) came from (1, 1): the finger 0.3 cells back draws it shorter.
    expect(tailPoint([2, 1], { x: 2.2, y: 1.5 }, only([1, 1]), [1, 1])).toEqual(
      {
        x: 2.2,
        y: 1.5,
      },
    );
  });

  it("snaps a diagonal to one orthogonal axis", () => {
    const p = tailPoint([0, 0], { x: 1.2, y: 1.2 }, open);
    expect(p.x === 0.5 || p.y === 0.5).toBe(true);
    expect(p).toEqual({ x: 1.2, y: 0.5 });
  });

  it("ignores a sideways drift on the line of travel", () => {
    // Came from (0, 1) to (1, 1): moving right, the hand 0.2 below the line.
    expect(tailPoint([1, 1], { x: 1.55, y: 1.7 }, open, [0, 1])).toEqual({
      x: 1.55,
      y: 1.5,
    });
    // Past the slack the turn grows from zero and meets the finger at the edge.
    const off = tailPoint(
      [1, 1],
      { x: 1.5, y: 1.5 + TAIL_SLACK + 0.05 },
      open,
      [0, 1],
    );
    expect(off.x).toBe(1.5);
    expect(off.y).toBeCloseTo(1.6);
    expect(tailPoint([1, 1], { x: 1.5, y: 2 }, open, [0, 1])).toEqual({
      x: 1.5,
      y: 2,
    });
  });
});
