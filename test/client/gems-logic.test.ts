import { describe, expect, it } from "vitest";
import e01 from "../../levels/gems/g-e01.json";
import h01 from "../../levels/gems/g-h01.json";
import m01 from "../../levels/gems/g-m01.json";
import {
  clashes,
  complete,
  cycle,
  DOT,
  EMPTY,
  emptyGrid,
  GEM,
  type Grid,
  gemsOf,
  nextHint,
  regionIds,
  reviewGrid,
  setCell,
} from "../../src/client/types/gems/logic.ts";
import {
  check,
  type Gem,
  type GemsData,
} from "../../src/core/types/gems-sim.ts";
import { solve } from "../../src/core/types/gems-solve.ts";

const LEVELS = { "g-e01": e01, "g-m01": m01, "g-h01": h01 };

const place = (grid: Grid, cells: readonly Gem[], v = GEM) =>
  cells.reduce((g, [x, y]) => setCell(g, y, x, v), grid);

/** Plays hints until none is left (a bounded number of times). */
function playHints(data: GemsData, start: Grid): Grid {
  let grid = start;
  for (let i = 0; i < 4 * data.n * data.n; i++) {
    const h = nextHint(data, grid);
    if (!h) break;
    grid = setCell(grid, h.r, h.c, h.v);
  }
  return grid;
}

/** The cells of each row, column and region without a gem that no gem rules
 * out (the test's own count). */
function forcedCells(data: GemsData, grid: Grid): Set<string> {
  const gems = gemsOf(grid);
  const units = new Map<string, string[]>();
  for (let y = 0; y < data.n; y++)
    for (let x = 0; x < data.n; x++) {
      const reg = (row: number, col: number) => data.regions[row]?.[col];
      const out = gems.some(
        ([gx, gy]) =>
          gx === x ||
          gy === y ||
          (Math.abs(gx - x) <= 1 && Math.abs(gy - y) <= 1) ||
          reg(gy, gx) === reg(y, x),
      );
      if (out) continue;
      for (const u of [`r${y}`, `c${x}`, `g${reg(y, x)}`])
        units.set(u, [...(units.get(u) ?? []), `${y},${x}`]);
    }
  return new Set(
    [...units.values()].filter((c) => c.length === 1).map((c) => c[0] ?? ""),
  );
}

describe("gems cycle", () => {
  it("goes empty, dot, gem, empty, and back", () => {
    expect([EMPTY, DOT, GEM].map((v) => cycle(v))).toEqual([DOT, GEM, EMPTY]);
    expect([EMPTY, DOT, GEM].map((v) => cycle(v, -1))).toEqual([
      GEM,
      EMPTY,
      DOT,
    ]);
  });
});

describe("gems grid helpers", () => {
  const data = e01.data as GemsData;

  it("returns the same grid for a no-op and lists gems row by row", () => {
    const g = emptyGrid(5);
    expect(setCell(g, 0, 0, EMPTY)).toBe(g);
    expect(setCell(g, 5, 0, GEM)).toBe(g);
    const two = place(place(g, [[3, 2]]), [[1, 0]]);
    expect(gemsOf(setCell(two, 4, 4, DOT))).toEqual([
      [1, 0],
      [3, 2],
    ]);
  });

  it("numbers regions by letter, A as 1", () => {
    expect(regionIds(data)[0]).toEqual([1, 1, 1, 2, 2]);
    expect(regionIds(data)[1]).toEqual([1, 3, 3, 2, 2]);
  });

  it("reviews only an accepted submission", () => {
    const sol = solve(data) as Gem[];
    expect(gemsOf(reviewGrid(data, { gems: sol }))).toEqual(sol);
    const wrong = sol.map(([x, y]): Gem => [y, x]);
    expect(reviewGrid(data, { gems: wrong })).toEqual(emptyGrid(5));
    expect(reviewGrid(data, null)).toEqual(emptyGrid(5));
  });
});

describe("gems clashes", () => {
  const data = e01.data as GemsData;

  it("rings both gems of a row, column, region or touching pair", () => {
    const g = emptyGrid(5);
    // Same row, 2 apart, regions A and B.
    expect(
      clashes(
        data,
        place(g, [
          [0, 0],
          [3, 0],
        ]),
      ),
    ).toEqual(new Set(["0,0", "0,3"]));
    // Diagonal neighbors in rows 3 and 4 (regions D and E).
    expect(
      clashes(
        data,
        place(g, [
          [1, 3],
          [2, 4],
        ]),
      ),
    ).toEqual(new Set(["3,1", "4,2"]));
    // Region E, apart in row and column.
    expect(
      clashes(
        data,
        place(g, [
          [2, 3],
          [4, 4],
        ]),
      ),
    ).toEqual(new Set(["3,2", "4,4"]));
    // Dots never count.
    expect(
      clashes(
        data,
        place(
          g,
          [
            [0, 0],
            [1, 1],
          ],
          DOT,
        ),
      ).size,
    ).toBe(0);
  });

  it("finds no clash on n gems exactly when core check accepts them", () => {
    for (const level of Object.values(LEVELS)) {
      const d = level.data as GemsData;
      const sol = solve(d) as Gem[];
      // The solution, then every solution with one gem moved anywhere.
      const tries: Gem[][] = [sol];
      sol.forEach((_, i) => {
        for (let y = 0; y < d.n; y++)
          for (let x = 0; x < d.n; x++)
            if (!sol.some(([sx, sy]) => sx === x && sy === y))
              tries.push(sol.map((g, j): Gem => (j === i ? [x, y] : g)));
      });
      for (const gems of tries) {
        const grid = place(emptyGrid(d.n), gems);
        expect(complete(d, grid)).toBe(check(d, gems).ok);
      }
    }
  });
});

describe("gems nextHint", () => {
  for (const [id, level] of Object.entries(LEVELS)) {
    const data = level.data as GemsData;
    const sol = solve(data) as Gem[];

    it(`solves ${id} from an empty board, one hint at a time`, () => {
      const grid = playHints(data, emptyGrid(data.n));
      expect(check(data, gemsOf(grid))).toEqual({ ok: true });
      expect(nextHint(data, grid)).toBeNull();
    });

    it(`solves ${id} from wrong gems and dots on the answer`, () => {
      let start = place(emptyGrid(data.n), sol, DOT);
      // Every cell of row 0 that is not the answer holds a gem.
      for (let x = 0; x < data.n; x++)
        if (sol[0]?.[0] !== x) start = setCell(start, 0, x, GEM);
      const grid = playHints(data, start);
      expect(check(data, gemsOf(grid))).toEqual({ ok: true });
    });

    it(`places a forced gem first on ${id} when there is one`, () => {
      let grid = emptyGrid(data.n);
      for (let i = 0; i < data.n; i++) {
        const h = nextHint(data, grid);
        if (!h) break;
        const forced = forcedCells(data, grid);
        if (forced.size > 0) expect(forced.has(`${h.r},${h.c}`)).toBe(true);
        grid = setCell(grid, h.r, h.c, h.v);
      }
    });
  }

  it("removes a wrong gem before placing one", () => {
    const data = e01.data as GemsData;
    const sol = solve(data) as Gem[];
    const [x, y] = sol[2] as Gem;
    const wrongX = (x + 2) % data.n;
    const grid = place(emptyGrid(data.n), [[wrongX, y]]);
    expect(nextHint(data, grid)).toEqual({ r: y, c: wrongX, v: EMPTY });
  });
});
