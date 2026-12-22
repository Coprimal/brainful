import { describe, expect, it } from "vitest";
import {
  attachBoardPointer,
  boardPoint,
  cellAt,
  cellsBetween,
} from "../../src/client/board/pointer.ts";

// 5x5 grid, rect 100px wide: viewBox spans 5.08 units, pad 0.04.
const rect = { left: 10, top: 20, width: 508, height: 508 };
const at = (ux: number, uy: number) => ({
  x: rect.left + (ux + 0.04) * 100,
  y: rect.top + (uy + 0.04) * 100,
});

describe("cellAt", () => {
  it("maps points to cells", () => {
    expect(cellAt(rect, at(0.5, 0.5), 5, 5)).toEqual({ x: 0, y: 0 });
    expect(cellAt(rect, at(2.5, 3.9), 5, 5)).toEqual({ x: 2, y: 3 });
    expect(cellAt(rect, at(4.99, 4.99), 5, 5)).toEqual({ x: 4, y: 4 });
  });
  it("ignores the pad and points outside", () => {
    expect(cellAt(rect, at(-0.02, 1), 5, 5)).toBeNull();
    expect(cellAt(rect, at(5.01, 1), 5, 5)).toBeNull();
    expect(cellAt(rect, { x: 0, y: 0 }, 5, 5)).toBeNull();
    expect(cellAt(rect, at(1, 6), 5, 5)).toBeNull();
  });
  it("handles an empty rect", () => {
    expect(
      cellAt({ left: 0, top: 0, width: 0, height: 0 }, { x: 0, y: 0 }, 5, 5),
    ).toBeNull();
  });
});

describe("cellsBetween", () => {
  it("is empty for the same cell", () => {
    expect(cellsBetween({ x: 1, y: 1 }, { x: 1, y: 1 })).toEqual([]);
  });
  it("fills a fast horizontal swipe in order", () => {
    expect(cellsBetween({ x: 0, y: 2 }, { x: 4, y: 2 })).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
  });
  it("fills a diagonal and a reverse vertical", () => {
    expect(cellsBetween({ x: 0, y: 0 }, { x: 2, y: 2 })).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ]);
    expect(cellsBetween({ x: 3, y: 4 }, { x: 3, y: 1 })).toEqual([
      { x: 3, y: 3 },
      { x: 3, y: 2 },
      { x: 3, y: 1 },
    ]);
  });
  it("ends at the target with one-step moves for shallow lines", () => {
    const out = cellsBetween({ x: 0, y: 0 }, { x: 5, y: 2 });
    expect(out.at(-1)).toEqual({ x: 5, y: 2 });
    expect(out).toHaveLength(5);
  });
});

describe("boardPoint", () => {
  // 5x5 grid with the default pad 0.05: 510px span 5.1 units, 100px per cell.
  const r = { left: 0, top: 0, width: 510, height: 510 };
  it("maps client points to board units, unfloored", () => {
    const p = boardPoint(r, { x: 255, y: 105 }, 5, 5);
    expect(p?.x).toBeCloseTo(2.5);
    expect(p?.y).toBeCloseTo(1);
  });
  it("keeps points outside the grid (the tail clamps, never freezes)", () => {
    const p = boardPoint(r, { x: -95, y: 600 }, 5, 5);
    expect(p?.x).toBeCloseTo(-1);
    expect(p?.y).toBeCloseTo(5.95);
  });
  it("is null for an empty rect", () => {
    expect(
      boardPoint(
        { left: 0, top: 0, width: 0, height: 0 },
        { x: 1, y: 1 },
        5,
        5,
      ),
    ).toBeNull();
  });
});

describe("attachBoardPointer", () => {
  // 5x5 grid with a pad of 0.4: 100px per cell.
  const press = (x: number, y: number, pad?: number) => {
    const el = Object.assign(new EventTarget(), {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 580,
        height: 580,
      }),
      setPointerCapture: () => {},
      releasePointerCapture: () => {},
    });
    const seen: unknown[] = [];
    const detach = attachBoardPointer(el as unknown as Element, () => ({
      cols: 5,
      rows: 5,
      pad,
      onDown: (cell, _kind, point) => seen.push(cell, point),
      onUp: (tap) => seen.push(tap),
    }));
    for (const type of ["pointerdown", "pointerup"])
      el.dispatchEvent(
        Object.assign(new Event(type), {
          pointerId: 1,
          isPrimary: true,
          pointerType: "touch",
          clientX: x,
          clientY: y,
        }),
      );
    detach();
    return seen;
  };

  it("gives a tap its point, without any frame", () => {
    const [cell, point, tap] = press(290, 90, 0.4);
    expect(cell).toEqual({ x: 2, y: 0 });
    expect((point as { x: number }).x).toBeCloseTo(2.5);
    expect((point as { y: number }).y).toBeCloseTo(0.5);
    expect(tap).toBe(true);
  });

  it("counts a press in a wide margin for the nearest cell", () => {
    expect(press(10, 290, 0.4)[0]).toEqual({ x: 0, y: 2 });
    expect(press(575, 290, 0.4)[0]).toEqual({ x: 4, y: 2 });
    // The default margin starts nothing.
    expect(press(2, 290)).toEqual([]);
  });
});
