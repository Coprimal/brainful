import { describe, expect, it } from "vitest";
import e01 from "../../levels/ink/ik-e01.json";
import h01 from "../../levels/ink/ik-h01.json";
import m01 from "../../levels/ink/ik-m01.json";
import { random } from "../../src/core/economy/daily.ts";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  type InkData,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/ink.ts";
import { type Paper, parsePaper } from "../../src/core/types/ink-sim.ts";
import { plainOrder, search } from "../../src/core/types/ink-solve.ts";

/** The levels, and how many drops the plain steps leave: 2 is 2 or more. */
const LEVELS = [
  ["ik-e01", e01.data, 0],
  ["ik-m01", m01.data, 0],
  ["ik-h01", h01.data, 2],
] as const;

// The rules are tested on boards written here only, never a real level's.

/** Every drop is found by a plain step. */
const PAIR: InkData = {
  rows: ["oooo.", "oooo.", ".oooo", "...o.", "....."],
  ages: [2, 1],
};
/** Every cell can be reached by two drops at least. */
const TRY: InkData = { rows: ["oo.", "oo#"], ages: [1, 2, 1] };
const PLUS = [".o.", "ooo", ".o."];
const SPOT = ["..o..", ".ooo.", "ooooo", ".ooo.", "..o.."];

const level = (data: unknown) => ({ data }) as unknown as Level;
const lay = (data: unknown, ...drops: number[][]) =>
  verify(level(data), { drops });

/** The number of solutions, by trying every cell for every drop. */
function countAll({ w, h, cells, ages }: Paper): number {
  const free = cells.flatMap((c, i) => (c === "#" ? [] : [i]));
  const far = cells.map((_, from) => {
    const steps = cells.map((_, i) => (i === from ? 0 : Infinity));
    // Enough rounds for the longest way there is.
    for (let round = 0; round < w * h; round++)
      for (const a of free)
        for (const b of free) {
          const [x, y] = [(a % w) - (b % w), ((a / w) | 0) - ((b / w) | 0)];
          if (Math.abs(x) + Math.abs(y) === 1)
            steps[b] = Math.min(steps[b], steps[a] + 1);
        }
    return steps;
  });
  const sets = new Set<string>();
  const go = (at: number[]): void => {
    if (at.length === ages.length) {
      const isInk = (i: number) => at.some((c, k) => far[c][i] <= ages[k]);
      if (free.every((i) => isInk(i) === (cells[i] === "o")))
        sets.add(String(at.map((c, k) => `${c}:${ages[k]}`).sort()));
      return;
    }
    for (const c of free) if (!at.includes(c)) go([...at, c]);
  };
  go([]);
  return sets.size;
}

describe("ink", () => {
  it.each([PAIR, TRY])("accepts its own solution: %o", (data) => {
    expect(schema.safeParse(data).success).toBe(true);
    expect(unique(data)).toBe("unique");
    expect(verify(level(data), solution(data))).toEqual({ ok: true });
  });

  it("wants exactly the ink of today, in any order", () => {
    expect(lay(PAIR, [1, 0, 2], [3, 2, 1])).toEqual({ ok: true });
    expect(lay(PAIR, [3, 2, 1], [1, 0, 2])).toEqual({ ok: true });
    // One cell too few, one too many.
    const [less, more] = [[...SPOT], [...SPOT]];
    less[0] = ".oo..";
    more[0] = ".....";
    expect(lay({ rows: SPOT, ages: [2] }, [2, 2, 2])).toEqual({ ok: true });
    expect(lay({ rows: less, ages: [2] }, [2, 2, 2]).reason).toBe(
      "too-little-ink",
    );
    expect(lay({ rows: more, ages: [2] }, [2, 2, 2]).reason).toBe(
      "too-much-ink",
    );
  });

  it("does not pass a wall, only goes around it", () => {
    expect(lay({ rows: ["oo#."], ages: [4] }, [0, 0, 4])).toEqual({ ok: true });
    const around = { rows: ["o#o", "ooo"], ages: [4] };
    expect(lay(around, [0, 0, 4])).toEqual({ ok: true });
    expect(lay({ ...around, ages: [3] }, [0, 0, 3]).reason).toBe(
      "too-little-ink",
    );
  });

  it("refuses wrong ages, two drops on a cell and cells that are none", () => {
    expect(lay(PAIR, [1, 0, 2]).reason).toBe("wrong-ages");
    expect(lay(PAIR, [1, 0, 2], [3, 2, 2]).reason).toBe("wrong-ages");
    expect(lay(PAIR, [1, 0, 2], [3, 2, 1], [0, 0, 1]).reason).toBe(
      "wrong-ages",
    );
    expect(lay({ rows: PLUS, ages: [1, 1] }, [1, 1, 1], [1, 1, 1]).reason).toBe(
      "same-cell",
    );
    expect(lay(TRY, [0, 1, 2], [0, 0, 1], [2, 1, 1]).reason).toBe("on-a-wall");
    // Right of the first row, where the second one starts, and below.
    expect(lay(TRY, [3, 0, 2], [0, 0, 1], [1, 1, 1]).reason).toBe("on-a-wall");
    expect(lay(TRY, [0, 2, 2], [0, 0, 1], [1, 1, 1]).reason).toBe("on-a-wall");
    expect(lay(PAIR, [8, 0, 2], [3, 2, 1]).reason).toBe("invalid-submission");
  });

  it("counts sets of drops", () => {
    // The drop of one day ago is wholly covered and may lie elsewhere.
    expect(unique({ rows: SPOT, ages: [2] })).toBe("unique");
    expect(unique({ rows: SPOT, ages: [2, 1] })).toBe("multiple");
    // Both would have to fall in the middle.
    expect(unique({ rows: PLUS, ages: [1, 1] })).toBe("none");
    expect(solution({ rows: PLUS, ages: [1, 1] })).toBeNull();
    expect(unique(PAIR, 1)).toBe("unknown");
  });

  it("is direct when plain steps place every drop", () => {
    expect([direct(PAIR), direct(TRY)]).toEqual([true, false]);
    expect(direct({ rows: SPOT, ages: [2, 1] })).toBe(false);
    // Its one step is plain, but the ink is not all covered then.
    expect(direct({ rows: ["ooo.o"], ages: [1] })).toBe(false);
  });

  it("orders the solution: plain steps first, then the oldest", () => {
    const order = (data: InkData) => plainOrder(parsePaper(data) as Paper);
    expect(order(PAIR)?.left).toBe(0);
    expect(order({ rows: ["ooo", ".oo"], ages: [1, 1, 1] })).toEqual({
      drops: [1, 2, 5].map((cell) => ({ cell, age: 1 })),
      left: 2,
    });
    expect(order(TRY)).toEqual({
      drops: [
        { cell: 3, age: 2 },
        { cell: 0, age: 1 },
        { cell: 4, age: 1 },
      ],
      left: 3,
    });
    expect(order({ rows: PLUS, ages: [1, 1] })).toBeNull();
  });

  it("finds as many solutions as trying everything", () => {
    const next = random("ink");
    const kinds = new Set<number>();
    for (let n = 0; n < 150; n++) {
      const cells = [..."............"].map(() =>
        next() < 0.15 ? "#" : next() < 0.75 ? "o" : ".",
      );
      const ages = [
        [1, 1],
        [2, 1],
        [2, 2],
        [2, 1, 1],
      ][n % 4];
      const paper = { w: 4, h: 3, cells, ages };
      const count = countAll(paper);
      expect(search(paper, Infinity).found, cells.join("")).toHaveLength(count);
      kinds.add(Math.min(count, 2));
    }
    expect([...kinds].sort()).toEqual([0, 1, 2]);
  });

  it("refuses wrong pieces, sizes and ages", () => {
    const has = (rows: unknown, ages: unknown = [1]) =>
      schema.safeParse({ rows, ages }).success;
    expect(has(["o.#"])).toBe(true);
    expect(has(Array(8).fill("oooooooo"), [4, 4, 4, 4, 4, 4])).toBe(true);
    for (const rows of [[], [""], ["o", "oo"], ["ox"], ["ooooooooo"]])
      expect(has(rows), rows.join("/")).toBe(false);
    expect(has(Array(9).fill("o"))).toBe(false);
    for (const ages of [[], [0], [5], [1.5], ["1"], [1, 1, 1, 1, 1, 1, 1]])
      expect(has(["ooo"], ages), ages.join()).toBe(false);
    expect(schema.safeParse({ ...PAIR, more: 1 }).success).toBe(false);
  });

  it.each(LEVELS)("level %s is as hard as it should be", (_, data, left) => {
    expect(verify(level(data), solution(data))).toEqual({ ok: true });
    expect(unique(data)).toBe("unique");
    const order = plainOrder(parsePaper(data) as Paper);
    expect(Math.min(order?.left ?? -1, 2)).toBe(left);
  });
});
