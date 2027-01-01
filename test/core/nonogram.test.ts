import { describe, expect, it } from "vitest";
import e01 from "../../levels/nonogram/n-e01.json";
import h01 from "../../levels/nonogram/n-h01.json";
import type { Level } from "../../src/core/level.ts";
import {
  byLines,
  direct,
  schema,
  submissionSchema,
  unique,
  verify,
} from "../../src/core/types/nonogram.ts";
import {
  check,
  levelProblem,
  MAX_SIZE,
  MIN_SIZE,
  type NonogramData,
  readLevel,
  runs,
} from "../../src/core/types/nonogram-sim.ts";
import { solve } from "../../src/core/types/nonogram-solve.ts";

// Pictures drawn here only, never a real level's. x→, y↓; `#` a filled
// cell, `.` an empty one.
//
// A 4×3 cup with a handle (the only way to fill it):
//
//          3  1 1  3  1
//   3      #   #   #  .
//   1 2    #   .   #  #
//   3      #   #   #  .
const DATA = {
  w: 4,
  h: 3,
  rows: [[3], [1, 2], [3]],
  cols: [[3], [1, 1], [3], [1]],
};
const SOLUTION = ["###.", "#.##", "###."];

// A 2×2 board whose clues fit two grids: either diagonal.
const TWO = { w: 2, h: 2, rows: [[1], [1]], cols: [[1], [1]] };

// Rows 3, 0, 3 fill the top and the bottom row: each column reads 1 1,
// never 2. Lines alone rule it out.
const NONE = { w: 3, h: 3, rows: [[3], [], [3]], cols: [[2], [2], [2]] };

const makeLevel = (data: unknown) => ({ data }) as unknown as Level;

const level = makeLevel(DATA);
const run = (grid: unknown) => verify(level, { grid });

describe("nonogram verify", () => {
  it("accepts a grid matching every clue", () => {
    expect(run(SOLUTION)).toEqual({ ok: true });
  });

  it("accepts any grid that matches every clue, not only one", () => {
    const two = makeLevel(TWO);
    expect(verify(two, { grid: ["#.", ".#"] })).toEqual({ ok: true });
    expect(verify(two, { grid: [".#", "#."] })).toEqual({ ok: true });
  });

  it("rejects a grid with one row off", () => {
    // The handle row slides left: row 2 reads 2 1, and columns 2 and 3 break.
    expect(run(["###.", "##.#", "###."])).toEqual({
      ok: false,
      reason: "clue-mismatch",
    });
  });

  it("rejects a grid whose rows match but a column does not", () => {
    expect(verify(makeLevel(TWO), { grid: ["#.", "#."] })).toEqual({
      ok: false,
      reason: "clue-mismatch",
    });
  });

  it("rejects the empty grid", () => {
    expect(run(["....", "....", "...."])).toEqual({
      ok: false,
      reason: "clue-mismatch",
    });
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a number", 3],
    ["a missing field", {}],
    ["a bare array", SOLUTION],
    ["an extra key", { grid: SOLUTION, extra: 1 }],
    ["grid: one string", { grid: SOLUTION.join("") }],
    ["grid: null", { grid: null }],
    ["grid: an object", { grid: { 0: "###." } }],
    ["a missing row", { grid: SOLUTION.slice(1) }],
    ["an extra row", { grid: [...SOLUTION, "...."] }],
    ["a short row", { grid: ["###", "#.##", "###."] }],
    ["a long row", { grid: ["###..", "#.##", "###."] }],
    // A cross is the view's own help: never sent.
    ["a cross", { grid: ["###x", "#.##", "###."] }],
    ["a space", { grid: ["### ", "#.##", "###."] }],
    ["a 1", { grid: ["1110", "#.##", "###."] }],
    ["a row as a number", { grid: [1110, "#.##", "###."] }],
    ["a row as an array", { grid: [["#", "#", "#", "."], "#.##", "###."] }],
    ["a row past the cap", { grid: ["#".repeat(MAX_SIZE + 1), "#.##"] }],
    ["huge rows", { grid: SOLUTION.map((r) => r.repeat(1_000)) }],
    ["huge grid", { grid: new Array(100_000).fill("###.") }],
  ])("rejects a malformed submission (%s) without throwing", (_, sub) => {
    expect(verify(level, sub)).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
  });

  it("caps the submission at MAX_SIZE rows of MAX_SIZE cells", () => {
    const row = "#".repeat(MAX_SIZE);
    const ok = { grid: new Array(MAX_SIZE).fill(row) };
    expect(submissionSchema.safeParse(ok).success).toBe(true);
    expect(
      submissionSchema.safeParse({ grid: new Array(MAX_SIZE + 1).fill(row) })
        .success,
    ).toBe(false);
    expect(submissionSchema.safeParse({ grid: [`${row}#`] }).success).toBe(
      false,
    );
  });

  it("check answers without zod: the wrong shape and a mismatch", () => {
    const d = readLevel(DATA) as NonogramData;
    expect(check(d, SOLUTION)).toEqual({ ok: true });
    for (const bad of [
      SOLUTION.slice(1),
      [null, ...SOLUTION.slice(1)],
      ["", "#.##", "###."],
      null,
      "###.#.#####.",
      { 0: "###." },
    ]) {
      expect(check(d, bad)).toEqual({
        ok: false,
        reason: "invalid-submission",
      });
    }
    expect(check(d, ["####", "#.##", "###."])).toEqual({
      ok: false,
      reason: "clue-mismatch",
    });
  });
});

describe("nonogram level data", () => {
  const full = (n: number) => ({
    w: n,
    h: n,
    rows: new Array(n).fill([n]),
    cols: new Array(n).fill([n]),
  });

  it("accepts the test boards, and the smallest and largest sizes", () => {
    for (const data of [DATA, TWO, NONE, full(MIN_SIZE), full(MAX_SIZE)]) {
      expect(levelProblem(data)).toBeUndefined();
      expect(schema.safeParse(data).success).toBe(true);
    }
    // A row or a column may be empty ([]).
    const hole = { w: 2, h: 2, rows: [[2], []], cols: [[1], [1]] };
    expect(levelProblem(hole)).toBeUndefined();
    expect(schema.safeParse(hole).success).toBe(true);
  });

  it("rejects an unknown key", () => {
    const extra = { ...DATA, extra: 1 };
    expect(levelProblem(extra)).toBeUndefined();
    expect(schema.safeParse(extra).success).toBe(false);
    expect(verify(makeLevel(extra), { grid: SOLUTION })).toEqual({
      ok: false,
      reason: "invalid-level",
    });
  });

  // Each one is a good level but for the one thing its name says.
  it.each([
    ["not-an-object", "null", null],
    ["not-an-object", "a string", "4x3"],
    ["size", "w 1", { w: 1, h: 2, rows: [[1], [1]], cols: [[2]] }],
    ["size", "w past MAX_SIZE", { ...full(MAX_SIZE), w: MAX_SIZE + 1 }],
    ["size", "h past MAX_SIZE", { ...full(MAX_SIZE), h: MAX_SIZE + 1 }],
    ["size", "w 2.5", { ...TWO, w: 2.5 }],
    ["size", "w as text", { ...TWO, w: "2" }],
    ["size", "no h", { w: 2, rows: TWO.rows, cols: TWO.cols }],
    ["clue-count", "no rows", { w: 2, h: 2, cols: TWO.cols }],
    ["clue-count", "a row clue missing", { ...DATA, rows: [[3], [1, 2]] }],
    ["clue-count", "a column clue too many", { ...TWO, cols: [[1], [1], []] }],
    ["clue-count", "rows as an object", { ...TWO, rows: { 0: [1], 1: [1] } }],
    ["bad-clue", "a 0 run", { ...TWO, rows: [[1], [0, 1]] }],
    ["bad-clue", "a negative run", { ...TWO, rows: [[1], [-1]] }],
    ["bad-clue", "a run of 1.5", { ...TWO, rows: [[1], [1.5]] }],
    ["bad-clue", "a run as text", { ...TWO, rows: [[1], ["1"]] }],
    ["bad-clue", "a clue as a number", { ...TWO, rows: [[1], 1] }],
    ["bad-clue", "a run past MAX_SIZE", { ...TWO, cols: [[1], [16]] }],
    [
      "too-long",
      "runs and gaps longer than the row",
      { w: 4, h: 2, rows: [[2, 2], []], cols: [[1], [1], [1], [1]] },
    ],
    [
      "too-long",
      "a run longer than the column",
      { w: 3, h: 2, rows: [[1], [2]], cols: [[3], [], []] },
    ],
    [
      "unequal-totals",
      "the columns fill one cell more",
      { ...DATA, cols: [[3], [1, 1], [3], [2]] },
    ],
    [
      "blank",
      "nothing to fill",
      { w: 2, h: 2, rows: [[], []], cols: [[], []] },
    ],
  ])("rejects a level: %s (%s)", (reason, _, data) => {
    expect(levelProblem(data)).toBe(reason);
    expect(schema.safeParse(data).success).toBe(false);
    expect(verify(makeLevel(data), { grid: SOLUTION })).toEqual({
      ok: false,
      reason: "invalid-level",
    });
    expect(unique(data)).toBe("none");
    expect(solve(data)).toBeNull();
  });

  it("plays clues with no solution and accepts no grid", () => {
    expect(verify(makeLevel(NONE), { grid: ["###", "...", "###"] })).toEqual({
      ok: false,
      reason: "clue-mismatch",
    });
  });
});

describe("nonogram direct", () => {
  it("is direct when a small board fills line by line", () => {
    expect(direct(e01.data)).toBe(true);
    // One solution, but no line by itself tells anything.
    const guess = {
      w: 4,
      h: 4,
      rows: [[1], [1], [2], [2]],
      cols: [[1, 1], [1], [1], [2]],
    };
    expect(unique(guess)).toBe("unique");
    expect(byLines(guess)).toEqual({ passes: 0, open: 16, clash: false });
    expect(direct(guess)).toBe(false);
    // Totals that agree, but no picture: the lines run into each other.
    const none = {
      w: 5,
      h: 5,
      rows: [[2, 1], [5], [2], [4], [3]],
      cols: [[2, 1], [2], [4], [5], [1, 2]],
    };
    expect(unique(none)).toBe("none");
    expect(byLines(none).clash).toBe(true);
    expect(direct(none)).toBe(false);
    // Line by line too, but too large to be easy.
    expect(byLines(h01.data).open).toBe(0);
    expect(direct(h01.data)).toBe(false);
  });
});

describe("nonogram unique and solve", () => {
  it("finds the one picture of the test cup", () => {
    expect(unique(DATA)).toBe("unique");
    expect(solve(DATA)).toEqual(SOLUTION);
  });

  it("finds the one picture of RG's n-e01", () => {
    const e01 = {
      w: 4,
      h: 4,
      rows: [[2], [4], [2], [2]],
      cols: [[1], [4], [4], [1]],
    };
    expect(unique(e01)).toBe("unique");
    expect(solve(e01)).toEqual([".##.", "####", ".##.", ".##."]);
  });

  it("says multiple for the 2×2 diagonals, and solve gives one of them", () => {
    expect(unique(TWO)).toBe("multiple");
    expect(check(TWO, solve(TWO))).toEqual({ ok: true });
  });

  it("says multiple for a 15×15 board of single cells", () => {
    const n = MAX_SIZE;
    const perm = { w: n, h: n, rows: full1(n), cols: full1(n) };
    expect(unique(perm)).toBe("multiple");
  });

  it("says none for contradictory clues, by lines or after a guess", () => {
    expect(unique(NONE)).toBe("none");
    expect(solve(NONE)).toBeNull();
    // No line rules anything out alone: only a guess shows it.
    const guessed = {
      w: 4,
      h: 4,
      rows: [[1], [1], [2], [2]],
      cols: [[2], [1], [1], [2]],
    };
    expect(unique(guessed)).toBe("none");
    expect(solve(guessed)).toBeNull();
  });

  it("gives up as unknown when the budget runs out, never a wrong answer", () => {
    expect(unique(TWO, 1)).toBe("unknown");
    expect(solve(TWO, 1)).toBeNull();
    // At every budget, each answer is "unknown" or the true one.
    for (const [data, truth] of [
      [TWO, "multiple"],
      [DATA, "unique"],
      [NONE, "none"],
    ] as const) {
      const seen = new Set<string>();
      for (let budget = 1; budget <= 2_000; budget++) {
        const r = unique(data, budget);
        expect(["unknown", truth]).toContain(r);
        seen.add(r);
      }
      expect(seen).toContain(truth);
    }
  });

  it("says none for invalid data, without throwing", () => {
    for (const bad of [null, 3, "x", {}, [], { ...TWO, w: 0 }]) {
      expect(unique(bad)).toBe("none");
      expect(solve(bad)).toBeNull();
    }
  });
});

function full1(n: number): number[][] {
  return Array.from({ length: n }, () => [1]);
}

// Every grid of a small board, keyed by its clues: how many grids give them
// and the first one. The truth `unique` is checked against.
describe("nonogram unique against brute force", () => {
  type Seen = { count: number; grid: string[] };

  function cluesOf(w: number, h: number, bits: number) {
    const on = (x: number, y: number) => ((bits >> (y * w + x)) & 1) === 1;
    const rows = Array.from({ length: h }, (_, y) =>
      runs(Array.from({ length: w }, (_, x) => on(x, y))),
    );
    const cols = Array.from({ length: w }, (_, x) =>
      runs(Array.from({ length: h }, (_, y) => on(x, y))),
    );
    const grid = Array.from({ length: h }, (_, y) =>
      Array.from({ length: w }, (_, x) => (on(x, y) ? "#" : ".")).join(""),
    );
    return { data: { w, h, rows, cols }, grid };
  }

  function enumerate(w: number, h: number): Map<string, Seen> {
    const all = new Map<string, Seen>();
    for (let bits = 0; bits < 1 << (w * h); bits++) {
      const { data, grid } = cluesOf(w, h, bits);
      const key = JSON.stringify(data);
      const seen = all.get(key);
      if (seen) seen.count++;
      else all.set(key, { count: 1, grid });
    }
    return all;
  }

  function expected(data: unknown, seen: Seen | undefined) {
    if (levelProblem(data) !== undefined) return "none"; // e.g. "blank"
    if (seen === undefined) return "none";
    return seen.count === 1 ? "unique" : "multiple";
  }

  function agree(data: unknown, seen: Seen | undefined): void {
    const want = expected(data, seen);
    expect(unique(data), JSON.stringify(data)).toBe(want);
    const got = solve(data);
    if (want === "none") expect(got).toBeNull();
    else expect(check(data as NonogramData, got)).toEqual({ ok: true });
    if (want === "unique") expect(got).toEqual(seen?.grid);
  }

  // A seeded generator, so a failure replays.
  function rng(seed: number) {
    let s = seed;
    return () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x80000000;
    };
  }

  const sizes = [
    [2, 2],
    [3, 2],
    [2, 3],
    [3, 3],
    [4, 2],
    [2, 4],
    [4, 3],
    [3, 4],
    [4, 4],
  ] as const;

  it.each(sizes)("agrees on every clue set of a %i×%i board", (w, h) => {
    const all = enumerate(w, h);
    for (const [key, seen] of all) agree(JSON.parse(key), seen);
  });

  it("agrees on random clue sets, some perturbed to have no solution", () => {
    const random = rng(42);
    const tables = new Map(
      sizes.map(([w, h]) => [`${w}x${h}`, enumerate(w, h)]),
    );
    const pick = <T>(list: readonly T[]): T =>
      list[Math.floor(random() * list.length)] as T;
    // Perturbed clues that still pass levelProblem but have no grid: the
    // ones only the search can refuse.
    let searchedNone = 0;
    for (let t = 0; t < 600; t++) {
      const [w, h] = pick(sizes);
      const table = tables.get(`${w}x${h}`) as Map<string, Seen>;
      const { data } = cluesOf(w, h, Math.floor(random() * (1 << (w * h))));
      // Perturb most of them, keeping the row and column totals equal:
      // swap two row clues, or grow one run of a row and one of a column.
      if (random() < 0.4) {
        const a = Math.floor(random() * h);
        const b = Math.floor(random() * h);
        [data.rows[a], data.rows[b]] = [
          data.rows[b] as number[],
          data.rows[a] as number[],
        ];
      } else if (random() < 0.7) {
        for (const side of [data.rows, data.cols]) {
          const line = pick(side.filter((c) => c.length > 0));
          if (line) {
            const k = Math.floor(random() * line.length);
            line[k] = (line[k] as number) + 1;
          }
        }
      }
      const seen = table.get(JSON.stringify(data));
      if (levelProblem(data) === undefined && seen === undefined) {
        searchedNone++;
      }
      agree(data, seen);
    }
    // The perturbation must reach the "none" side for this test to count.
    expect(searchedNone).toBeGreaterThan(50);
  });
});
