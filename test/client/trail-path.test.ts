import { describe, expect, it } from "vitest";
import e01 from "../../levels/trail/t-e01.json";
import h01 from "../../levels/trail/t-h01.json";
import m01 from "../../levels/trail/t-m01.json";
import {
  enter,
  full,
  type Path,
  undo,
} from "../../src/client/types/trail/path.ts";
import { check, type TrailData } from "../../src/core/types/trail-sim.ts";

const LEVELS = { "t-e01": e01, "t-m01": m01, "t-h01": h01 };

const D: TrailData = {
  w: 3,
  h: 3,
  clues: [
    { x: 0, y: 0, n: 1 },
    { x: 2, y: 2, n: 2 },
  ],
  walls: [{ x: 1, y: 0, side: "d" }],
};

const play = (data: TrailData, cells: [number, number][]): Path =>
  cells.reduce<Path>((p, c) => enter(data, p, c), []);

describe("trail path reducer", () => {
  it("starts only on clue 1", () => {
    expect(enter(D, [], [1, 1])).toEqual([]);
    expect(enter(D, [], [0, 0])).toEqual([[0, 0]]);
  });

  it("extends over a legal neighbour", () => {
    expect(
      play(D, [
        [0, 0],
        [1, 0],
      ]),
    ).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it("is blocked by a wall, a diagonal and the next clue out of order", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
    ]);
    expect(enter(D, p, [1, 1])).toBe(p);
    expect(enter(D, p, [2, 1])).toBe(p);
    const q = play(D, [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
    expect(enter(D, q, [2, 2])).toHaveLength(5);
  });

  it("backtracks to a cell already on the path", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ]);
    expect(enter(D, p, [1, 0])).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it("continues from the end and ignores the head cell", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
    ]);
    expect(enter(D, p, [1, 0])).toBe(p);
    expect(enter(D, p, [2, 0])).toHaveLength(3);
  });

  it("undoes one step at a time", () => {
    const p = play(D, [
      [0, 0],
      [1, 0],
    ]);
    expect(undo(p)).toEqual([[0, 0]]);
    expect(undo([])).toEqual([]);
  });

  it("detects a full board", () => {
    const p = play(D, [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 1],
      [2, 1],
      [2, 0],
      [1, 0],
    ]);
    expect(full(D, p)).toBe(false);
    expect(full(D, [...p, [2, 2]])).toBe(true);
  });
});

describe("trail levels through the reducer", () => {
  for (const id of ["t-e01", "t-m01", "t-h01"]) {
    it(`solves ${id} to a core-verified path`, () => {
      const level = LEVELS[id as keyof typeof LEVELS] as {
        data: TrailData;
      };
      const data = level.data;
      const start = data.clues.find((c) => c.n === 1);
      if (!start) throw new Error("no clue 1");
      // Depth-first search that moves only through the reducer.
      const dirs: [number, number][] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      const go = (p: Path): Path | undefined => {
        if (full(data, p)) return check(data, p).ok ? p : undefined;
        const [hx, hy] = p[p.length - 1] as [number, number];
        for (const [dx, dy] of dirs) {
          const n = enter(data, p, [hx + dx, hy + dy]);
          if (n.length === p.length + 1) {
            const r = go(n);
            if (r) return r;
          }
        }
        return undefined;
      };
      const solved = go(enter(data, [], [start.x, start.y]));
      expect(solved).toBeDefined();
      expect(check(data, solved)).toEqual({ ok: true });
    });
  }
});
