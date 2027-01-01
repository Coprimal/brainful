import { describe, expect, it } from "vitest";
import e01 from "../../levels/pipes/i-e01.json";
import h01 from "../../levels/pipes/i-h01.json";
import m01 from "../../levels/pipes/i-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/pipes.ts";
import {
  check,
  levelProblem,
  type PipesData,
  parseRows,
  rowsOf,
  SIDES,
  turned,
} from "../../src/core/types/pipes-sim.ts";
import { solve } from "../../src/core/types/pipes-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const SOLVED = ["6a8", "3c4", "2b9"];
const DATA: PipesData = {
  rows: ["658", "364", "2b6"],
  source: { x: 0, y: 0 },
};

describe("pipes verify", () => {
  it("accepts a solved board and the solver's own", () => {
    expect(verify(level(DATA), { rows: SOLVED })).toEqual({ ok: true });
    expect(verify(level(DATA), solution(DATA))).toEqual({ ok: true });
  });

  it("rejects a leak, changed tiles and a wrong shape", () => {
    const reason = (rows: unknown) => verify(level(DATA), { rows }).reason;
    // The bottom left end points up, at a tile that is closed there.
    expect(reason(["6a8", "3c4", "1b9"])).toBe("leak");
    expect(reason(["6a8", "3c4", "3b9"])).toBe("tiles-changed");
    expect(reason(["6a8", "3c4"])).toBe("invalid-submission");
    expect(reason(["6a8", "3c4", "2b0"])).toBe("invalid-submission");
  });

  it("rejects a closed loop of tiles that no water reaches", () => {
    // Nothing leaks, but the four tiles at the top right only feed each other.
    const data = { rows: ["86c", "539", "428"], source: { x: 0, y: 0 } };
    const rows = ["46c", "539", "128"];
    expect(verify(level(data), { rows })).toEqual({ ok: false, reason: "dry" });
  });
});

describe("pipes levels", () => {
  it("refuses bad sizes, tiles and sources", () => {
    const bad = (patch: object) => levelProblem({ ...DATA, ...patch });
    expect(levelProblem(DATA)).toBeUndefined();
    expect(levelProblem(null)).toBeDefined();
    expect(bad({ rows: ["65", "36"] })).toMatch(/rows/);
    expect(bad({ rows: ["658", "364", "2b"] })).toMatch(/rows/);
    expect(bad({ rows: ["658", "304", "2b6"] })).toMatch(/rows/);
    expect(bad({ rows: Array(10).fill("658") })).toMatch(/rows/);
    expect(bad({ source: { x: 3, y: 0 } })).toMatch(/off/);
    expect(bad({ source: null })).toBeDefined();
    expect(bad({ rows: SOLVED })).toMatch(/solved/);
    expect(schema.safeParse({ ...DATA, extra: 1 }).success).toBe(false);
  });

  it("counts what trying every turn counts", () => {
    let seed = 5;
    const rand = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const seen = new Set<string>();
    const boards = [SOLVED, ["6ac", "5f5", "3a9"], ["6ac", "3e9", "2b8"]];
    for (let k = 0; k < 60; k++) {
      const goal = parseRows(boards[k % 3])?.tiles ?? [];
      const tiles = goal.map((t) => turned(t, rand(4)));
      // Now and then another tile, so that some boards have no answer.
      if (rand(3) === 0) tiles[rand(9)] = 1 + rand(15);
      const data = { rows: rowsOf(3, tiles), source: { x: rand(3), y: 1 } };
      if (levelProblem(data)) continue;
      let count = 0;
      const each = (i: number, now: number[]) => {
        if (i === 9) {
          if (check(data, rowsOf(3, now)).ok) count++;
          return;
        }
        const ways = new Set(SIDES.map((n) => turned(tiles[i] ?? 0, n)));
        for (const t of ways) {
          // Ends off the border can't be right: far fewer boards to try.
          if (i < 3 && t & 1) continue;
          if (i > 5 && t & 4) continue;
          if (i % 3 === 0 && t & 8) continue;
          if (i % 3 === 2 && t & 2) continue;
          each(i + 1, [...now, t]);
        }
      };
      each(0, []);
      const want = count > 1 ? "multiple" : count === 1 ? "unique" : "none";
      expect(unique(data), JSON.stringify(data)).toBe(want);
      expect(check(data, solve(data)).ok).toBe(count > 0);
      seen.add(want);
    }
    expect(seen).toContain("none");
    expect(seen).toContain("unique");
  });

  it("never answers wrong when it runs out of steps", () => {
    for (const budget of [1, 5, 10, 20])
      expect(["unknown", "unique"]).toContain(unique(DATA, budget));
    expect(unique(DATA, 1)).toBe("unknown");
    expect(solve(DATA, 1)).toBeNull();
  });
});

describe("pipes direct", () => {
  it("is direct when the turns settle on a small board", () => {
    expect(direct(e01.data)).toBe(true);
    // One solution, but it takes trying a turn.
    expect(unique(h01.data)).toBe("unique");
    expect(direct(h01.data)).toBe(false);
    // Settles too, but too large to be easy.
    expect(direct(m01.data)).toBe(false);
    // Small, with one solution, but it takes trying a turn.
    const guess = {
      rows: ["4c44", "17b6", "8f34", "4bac"],
      source: { x: 1, y: 2 },
    };
    expect(unique(guess)).toBe("unique");
    expect(direct(guess)).toBe(false);
  });
});
