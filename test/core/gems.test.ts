import { describe, expect, it } from "vitest";
import e01 from "../../levels/gems/g-e01.json";
import h01 from "../../levels/gems/g-h01.json";
import m01 from "../../levels/gems/g-m01.json";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, unique, verify } from "../../src/core/types/gems.ts";
import { check, levelProblem } from "../../src/core/types/gems-sim.ts";
import { crossOut, guessesOf, solve } from "../../src/core/types/gems-solve.ts";

// A 5x5 map with exactly one solution, SOLUTION.
const REGIONS = ["AAAEE", "AAEEE", "DDBEE", "DDDEE", "CCCCC"];
const SOLUTION = [
  [1, 0],
  [4, 1],
  [2, 2],
  [0, 3],
  [3, 4],
];
const DATA = { n: 5, regions: REGIONS };
// One region per row: the region rule is the row rule, many solutions.
const STRIPES = ["AAAAA", "BBBBB", "CCCCC", "DDDDD", "EEEEE"];
const level = (data: unknown) => ({ data }) as unknown as Level;
const at = (gems: unknown, data: unknown = DATA) =>
  verify(level(data), { gems }).reason;

describe("gems verify", () => {
  it("accepts a valid placement", () => {
    expect(verify(level(DATA), { gems: SOLUTION })).toEqual({ ok: true });
    // Order does not matter.
    expect(verify(level(DATA), { gems: [...SOLUTION].reverse() })).toEqual({
      ok: true,
    });
  });

  it("rejects two gems touching on a diagonal", () => {
    // One per row, column and stripe, but (0,0) and (1,1) touch.
    const diagonal = [0, 1, 2, 3, 4].map((i) => [i, i]);
    expect(at(diagonal, { n: 5, regions: STRIPES })).toBe("touch");
  });

  it("rejects two gems in a region", () => {
    // (0,0) and (1,1) are both in A, so region comes before touch.
    expect(at([0, 1, 2, 3, 4].map((i) => [i, i]))).toBe("region");
  });

  it("rejects two gems in a row or a column", () => {
    expect(
      at([
        [0, 0],
        [2, 0],
        [4, 2],
        [1, 3],
        [3, 4],
      ]),
    ).toBe("row");
    expect(
      at([
        [1, 0],
        [4, 1],
        [1, 2],
        [0, 3],
        [3, 4],
      ]),
    ).toBe("col");
  });

  it("rejects too few, duplicate or off-board gems", () => {
    expect(at(SOLUTION.slice(0, 4))).toBe("count");
    expect(at([...SOLUTION.slice(0, 4), [1, 0]])).toBe("count");
    expect(at([...SOLUTION, [0, 0]])).toBe("count");
    // In range for n = 9, so it parses, but off a 5x5 board.
    expect(at([...SOLUTION.slice(0, 4), [7, 4]])).toBe("count");
    expect(at([])).toBe("count");
  });

  it("rejects bad levels and submissions", () => {
    expect(
      verify(level({ ...DATA, extra: 1 }), { gems: SOLUTION }).reason,
    ).toBe("invalid-level");
    expect(verify(level({ n: 5 }), { gems: SOLUTION }).reason).toBe(
      "invalid-level",
    );
    expect(verify(level(DATA), { gems: SOLUTION, extra: 1 }).reason).toBe(
      "invalid-submission",
    );
    for (const bad of [[0, 0, 0], [0], [9, 0], [-1, 0], [0.5, 0], ["0", 0]])
      expect(at([bad, ...SOLUTION.slice(1)])).toBe("invalid-submission");
    expect(at(Array(10).fill([0, 0]))).toBe("invalid-submission");
  });
});

describe("gems schema", () => {
  it("rejects extra keys and out-of-range n", () => {
    expect(schema.safeParse(DATA).success).toBe(true);
    expect(schema.safeParse({ ...DATA, extra: 1 }).success).toBe(false);
    expect(
      schema.safeParse({ n: 4, regions: ["AABB", "AABB", "CCDD", "CCDD"] })
        .success,
    ).toBe(false);
    const ten = Array.from({ length: 10 }, () => "A".repeat(10));
    expect(schema.safeParse({ n: 10, regions: ten }).success).toBe(false);
  });
});

describe("gems levelProblem", () => {
  it("accepts a valid map", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(levelProblem({ n: 5, regions: STRIPES })).toBeUndefined();
  });

  it("rejects bad sizes, chars and junk", () => {
    for (const n of [4, 10, 5.5, "5", undefined])
      expect(levelProblem({ n, regions: STRIPES })).toMatch(/n must/);
    expect(levelProblem({ n: 5, regions: STRIPES.slice(1) })).toMatch(
      /regions must/,
    );
    expect(
      levelProblem({ n: 5, regions: ["AAAAAA", ...STRIPES.slice(1)] }),
    ).toMatch(/regions must/);
    for (const row of ["aaaaa", "JJJJJ", "AAA.A"])
      expect(
        levelProblem({ n: 5, regions: [row, ...STRIPES.slice(1)] }),
      ).toMatch(/regions must/);
    expect(levelProblem(null)).toBeDefined();
  });

  it("rejects a wrong region count", () => {
    const four = [...STRIPES.slice(0, 4), "DDDDD"];
    expect(levelProblem({ n: 5, regions: four })).toMatch(/exactly n/);
    const six = ["ABCDE", "FFFFF", "FFFFF", "FFFFF", "FFFFF"];
    expect(levelProblem({ n: 5, regions: six })).toMatch(/exactly n/);
  });

  it("rejects a disconnected region", () => {
    // B is at (1,0) and (4,4); a diagonal touch does not join cells either.
    const apart = ["ABCDE", "AAAAA", "AAAAA", "AAAAA", "AAAAB"];
    expect(levelProblem({ n: 5, regions: apart })).toMatch(/not connected/);
    const diagonal = ["ABCDE", "BAAAA", "AAAAA", "AAAAA", "AAAAA"];
    expect(levelProblem({ n: 5, regions: diagonal })).toMatch(/not connected/);
  });
});

describe("gems solver", () => {
  it("tells unique from multiple and none", () => {
    expect(unique(DATA)).toBe("unique");
    expect(unique({ n: 5, regions: STRIPES })).toBe("multiple");
    const nine = Array.from({ length: 9 }, (_, i) => "ABCDEFGHI"[i]?.repeat(9));
    expect(unique({ n: 9, regions: nine })).toBe("multiple");
    // A and B are both only in row 0.
    const none = {
      n: 5,
      regions: ["ABCCC", "CCCCC", "DDDDD", "EEEEE", "EEEEE"],
    };
    expect(levelProblem(none)).toBeUndefined();
    expect(unique(none)).toBe("none");
    expect(unique({ n: 4, regions: STRIPES })).toBe("none");
  });

  it("solves to the one solution, or null", () => {
    expect(solve(DATA)).toEqual(SOLUTION);
    expect(
      solve({ n: 5, regions: ["ABCCC", "CCCCC", "DDDDD", "EEEEE", "EEEEE"] }),
    ).toBeNull();
    expect(solve({ n: 4, regions: STRIPES })).toBeNull();
  });

  it("matches brute force on random 5x5 maps", () => {
    // mulberry32: a seeded PRNG, so the maps are the same on every run.
    let seed = 7;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const n = 5;
    // Grow n seeds into n connected regions, one random cell at a time.
    const randomMap = (): string[] => {
      const cell = Array<number>(n * n).fill(-1);
      for (let k = 0; k < n; ) {
        const i = Math.floor(rand() * n * n);
        if (cell[i] === -1) cell[i] = k++;
      }
      for (let left = n * n - n; left > 0; ) {
        const i = Math.floor(rand() * n * n);
        if (cell[i] === -1) continue;
        const x = i % n;
        const y = Math.floor(i / n);
        const free = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ].filter(
          ([a, b]) =>
            a !== undefined &&
            b !== undefined &&
            a >= 0 &&
            b >= 0 &&
            a < n &&
            b < n &&
            cell[b * n + a] === -1,
        );
        const pick = free[Math.floor(rand() * free.length)];
        if (pick === undefined) continue;
        cell[(pick[1] as number) * n + (pick[0] as number)] = cell[i] as number;
        left--;
      }
      return Array.from({ length: n }, (_, y) =>
        cell
          .slice(y * n, (y + 1) * n)
          .map((c) => "ABCDE"[c])
          .join(""),
      );
    };
    // Every permutation of the columns 0..n-1: gem (perm[y], y) per row.
    const perms = (rest: number[]): number[][] =>
      rest.length === 0
        ? [[]]
        : rest.flatMap((c, i) =>
            perms([...rest.slice(0, i), ...rest.slice(i + 1)]).map((p) => [
              c,
              ...p,
            ]),
          );
    const all = perms([0, 1, 2, 3, 4]);
    // The rule of crossOut, one cell at a time: the cells that stay.
    const crossedOut = (regions: string[]): string[] => {
      const regionOf = ([x, y]: number[]) =>
        regions[y as number]?.[x as number];
      const groupsOf = ([x, y]: number[]) => [
        `x${x}`,
        `y${y}`,
        regionOf([x as number, y as number]) as string,
      ];
      const clash = (a: number[], b: number[]) =>
        a.join() !== b.join() &&
        (groupsOf(a).some((group) => groupsOf(b).includes(group)) ||
          a.every((v, i) => Math.abs(v - (b[i] as number)) < 2));
      const groups = [
        ...new Set(
          regions.flatMap((row, y) =>
            [...row].flatMap((_, x) => groupsOf([x, y])),
          ),
        ),
      ];
      const left = regions.flatMap((row, y) => [...row].map((_, x) => [x, y]));
      for (;;) {
        const i = left.findIndex((a) =>
          groups.some((group) =>
            left.every((b) => !groupsOf(b).includes(group) || clash(a, b)),
          ),
        );
        if (i < 0) return left.map(String);
        left.splice(i, 1);
      }
    };
    const seen = new Set<string>();
    for (let k = 0; k < 80; k++) {
      const data = { n, regions: randomMap() };
      expect(levelProblem(data)).toBeUndefined();
      const answers = all
        .map((p) => p.map((x, y) => [x, y]))
        .filter((gems) => check(data, gems).ok);
      const count = answers.length;
      const want = count === 0 ? "none" : count === 1 ? "unique" : "multiple";
      expect(unique(data)).toBe(want);
      seen.add(want);
      // Crossing out never takes a cell of a solution.
      const left = crossedOut(data.regions);
      expect(crossOut(data).left).toBe(left.length);
      for (const gems of answers)
        expect(left).toEqual(expect.arrayContaining(gems.map(String)));
      if (count === 0) expect(direct(data)).toBe(false);
      const first = solve(data);
      expect(first !== null).toBe(count > 0);
      if (first !== null)
        expect(verify(level(data), { gems: first })).toEqual({ ok: true });
    }
    expect([...seen].sort()).toEqual(["multiple", "none", "unique"]);
  });
});

describe("gems direct", () => {
  it("holds for the easy level, not for the medium and the hard one", () => {
    expect([e01, m01, h01].map(({ data }) => direct(data))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("does not hold for a board of easy size that needs a guess", () => {
    const regions = ["CCDAA", "CDDDA", "DDDBB", "EDDBB", "EEEEE"];
    expect(unique({ n: 5, regions })).toBe("unique");
    expect(direct({ n: 5, regions })).toBe(false);
    expect(guessesOf({ n: 5, regions })).toBe(2);
  });

  it("takes no board above 5x5, though crossing out settles it", () => {
    expect(crossOut(m01.data).left).toBe(7);
    expect(guessesOf(m01.data)).toBe(0);
  });

  it("says no to a board without a solution, and to no board", () => {
    const regions = ["ABCCC", "CCCCC", "DDDDD", "EEEEE", "EEEEE"];
    expect(direct({ n: 5, regions })).toBe(false);
    expect(direct(null)).toBe(false);
  });
});
