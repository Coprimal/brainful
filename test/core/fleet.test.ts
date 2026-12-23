import { describe, expect, it } from "vitest";
import e01 from "../../levels/fleet/fl-e01.json";
import e02 from "../../levels/fleet/fl-e02.json";
import h01 from "../../levels/fleet/fl-h01.json";
import m01 from "../../levels/fleet/fl-m01.json";
import m02 from "../../levels/fleet/fl-m02.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/fleet.ts";
import {
  around,
  check,
  type FleetData,
  levelProblem,
  shipsOf,
} from "../../src/core/types/fleet-sim.ts";
import { bySteps } from "../../src/core/types/fleet-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
/** A board with no number: only the ships and how they lie count. */
const bare = (...ships: number[]): FleetData => ({
  rows: ["....", "....", "....", "...."],
  ships,
});

describe("fleet verify", () => {
  it.each([e01, e02, m01, m02, h01])(
    "accepts the solution of $id, its only one",
    (l) => {
      expect(verify(level(l.data), solution(l.data))).toEqual({ ok: true });
      expect(unique(l.data)).toBe("unique");
    },
  );

  it("refuses ships that touch, bend, or are not the ones listed", () => {
    const reason = (rows: string[], ...ships: number[]) =>
      verify(level(bare(...ships)), { rows }).reason;
    expect(reason(["##..", "....", "...#", "...."], 2, 1)).toBeUndefined();
    expect(reason(["##..", "..#.", "....", "...."], 2, 1)).toBe("touch");
    expect(reason(["##..", ".#..", "....", "...."], 3)).toBe("touch");
    expect(reason(["##..", "....", "...#", "...."], 2, 2)).toBe("ships");
    expect(reason(["###.", "....", "....", "...."], 2, 1)).toBe("ships");
  });

  it("refuses a ship on a number and a number that counts wrong", () => {
    const data = { rows: ["1...", "....", "....", "...."], ships: [2] };
    const reason = (rows: string[]) => verify(level(data), { rows }).reason;
    expect(reason([".##.", "....", "....", "...."])).toBeUndefined();
    expect(reason(["##..", "....", "....", "...."])).toBe("on-number");
    expect(reason(["..##", "....", "....", "...."])).toBe("number");
    expect(reason([".##.", "....", "...."])).toBe("invalid-submission");
    expect(check(data, [".##.", "....", "...", "...."]).reason).toBe(
      "bad-board",
    );
  });
});

describe("fleet levels", () => {
  it("refuses bad sizes, cells and ships", () => {
    const ok = bare(2, 1);
    const bad = (patch: object) => levelProblem({ ...ok, ...patch });
    expect(levelProblem(ok)).toBeNull();
    expect(levelProblem(null)).toBe("not-an-object");
    expect(bad({ rows: ["9...", "....", "....", "...."] })).toBe("rows");
    expect(bad({ rows: ["...", "...", "..."] })).toBe("size");
    expect(bad({ rows: ["....", "....", "....", "..."] })).toBe("size");
    expect(bad({ ships: [] })).toBe("ships");
    expect(bad({ ships: [5] })).toBe("ships");
    expect(bad({ ships: [1, 2] })).toBe("ships-order");
    expect(schema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
  });

  it("counts what trying every 4 x 4 board counts", () => {
    // Every board whose ships do not touch, each with its ship list.
    const boards: { rows: string[]; ships: number[] }[] = [];
    for (let bits = 1; bits < 1 << 16; bits++) {
      const cells = Array.from({ length: 16 }, (_, i) => (bits >> i) & 1);
      const rows = [0, 4, 8, 12].map((y) =>
        cells
          .slice(y, y + 4)
          .map((on) => (on ? "#" : "."))
          .join(""),
      );
      const ships = shipsOf(
        4,
        cells.map((on) => on === 1),
      )
        .map((s) => s.length)
        .sort((a, b) => b - a);
      if (check({ rows: bare().rows, ships }, rows).ok)
        boards.push({ rows, ships });
    }
    const found = new Set<string>();
    for (let k = 0; k < boards.length; k += 3) {
      const { rows, ships } = boards[k] ?? { rows: [], ships: [] };
      const on = [...rows.join("")].map((c) => c === "#");
      // Some of its numbers, and now and then one that is not true.
      const cells = on.map((ship, i) => {
        if (ship || (k * 7 + i * 5) % 11 < 6) return ".";
        const n = around(4, 4, i).filter((j) => on[j]).length;
        return String(k % 5 === 0 && i === 15 ? (n + 1) % 9 : n);
      });
      const data = {
        rows: [0, 4, 8, 12].map((y) => cells.slice(y, y + 4).join("")),
        ships,
      };
      const count = boards.filter(
        (b) => b.ships.join() === ships.join() && check(data, b.rows).ok,
      ).length;
      const want = count > 1 ? "multiple" : count === 1 ? "unique" : "none";
      expect(unique(data), JSON.stringify(data)).toBe(want);
      expect(solution(data) !== null).toBe(count > 0);
      found.add(want);
    }
    expect([...found].sort()).toEqual(["multiple", "none", "unique"]);
  });

  it("climbs: numbers alone, then ships never touch, then a look ahead", () => {
    const steps = (l: { data: FleetData }) =>
      [false, true].map((corners) => bySteps(l.data, corners));
    expect([e01, e02].map((l) => direct(l.data))).toEqual([true, true]);
    expect([m01, m02].map(steps)).toEqual([
      [false, true],
      [false, true],
    ]);
    expect(steps(h01)).toEqual([false, false]);
    expect([m01, m02, h01].some((l) => direct(l.data))).toBe(false);
  });
});
