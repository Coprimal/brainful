import { describe, expect, it } from "vitest";
import e01 from "../../levels/lights/l-e01.json";
import h01 from "../../levels/lights/l-h01.json";
import m01 from "../../levels/lights/l-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  MAX_COLS,
  MAX_ROWS,
  MAX_TAPS,
  schema,
  unique,
  verify,
} from "../../src/core/types/lights.ts";
import {
  check,
  differ,
  type LightsData,
  levelProblem,
  lit,
  readLevel,
  replay,
} from "../../src/core/types/lights-sim.ts";
import { solve } from "../../src/core/types/lights-solve.ts";

// Boards written here only, never a real level's. x→, y↓; `*` lit, `.` dark.
//
// A 4×2 board, all dark, whose picture is what a tap on the top-left corner
// (0,0) and one on the bottom-right corner (3,1) light: (0,0) switches
// (0,0) (1,0) (0,1); (3,1) switches (3,1) (3,0) (2,1).
//
// start:  ....    target:  **.*
//         ....             *.**
const DATA = {
  w: 4,
  h: 2,
  start: ["....", "...."],
  target: ["**.*", "*.**"],
};
const SOLUTION = [
  [0, 0],
  [3, 1],
];

const makeLevel = (data: unknown) => ({ data }) as unknown as Level;

const level = makeLevel(DATA);
const run = (taps: unknown) => verify(level, { taps });

describe("lights verify", () => {
  it("accepts a solution", () => {
    expect(run(SOLUTION)).toEqual({ ok: true });
  });

  it("accepts the taps in any order, and extra taps that cancel out", () => {
    expect(run([...SOLUTION].reverse())).toEqual({ ok: true });
    expect(run([[2, 1], ...SOLUTION, [2, 1]])).toEqual({ ok: true });
  });

  it("rejects taps that leave the board off the picture", () => {
    expect(run([])).toEqual({ ok: false, reason: "not-target" });
    expect(run(SOLUTION.slice(1))).toEqual({
      ok: false,
      reason: "not-target",
    });
    expect(run([...SOLUTION, [0, 0]])).toEqual({
      ok: false,
      reason: "not-target",
    });
  });

  it("enforces maxTaps when the level sets it", () => {
    const capped = makeLevel({ ...DATA, maxTaps: 2 });
    expect(verify(capped, { taps: SOLUTION })).toEqual({ ok: true });
    // Four taps still match the picture, but the level allows two.
    expect(verify(capped, { taps: [[1, 1], ...SOLUTION, [1, 1]] })).toEqual({
      ok: false,
      reason: "too-many-taps",
    });
    const tight = makeLevel({ ...DATA, maxTaps: 1 });
    expect(verify(tight, { taps: SOLUTION })).toEqual({
      ok: false,
      reason: "too-many-taps",
    });
  });

  it("checks the taps' cells before their count", () => {
    const capped = makeLevel({ ...DATA, maxTaps: 1 });
    expect(verify(capped, { taps: [...SOLUTION, [4, 0]] })).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
  });

  it.each([
    ["missing field", {}],
    ["null", null],
    ["undefined", undefined],
    ["a number", 3],
    ["a bare array", SOLUTION],
    ["an extra key", { taps: SOLUTION, extra: 1 }],
    ["taps: string", { taps: "1,0" }],
    ["taps: object", { taps: { 0: [1, 0] } }],
    ["taps: null", { taps: null }],
    ["x off the board", { taps: [[4, 0]] }],
    ["y off the board", { taps: [[0, 2]] }],
    ["x past the cap", { taps: [[MAX_COLS, 0]] }],
    ["negative", { taps: [[-1, 0]] }],
    ["non-integer", { taps: [[1.5, 0]] }],
    ["as text", { taps: [["1", "0"]] }],
    ["a tap of one number", { taps: [[1]] }],
    ["a tap of three numbers", { taps: [[1, 0, 0]] }],
    ["a tap as an object", { taps: [{ x: 1, y: 0 }] }],
    ["a cell index", { taps: [1] }],
    ["a null tap", { taps: [null] }],
    ["over MAX_TAPS", { taps: new Array(MAX_TAPS + 1).fill([0, 0]) }],
    ["huge", { taps: new Array(100_000).fill([0, 0]) }],
  ])("rejects a malformed submission (%s) without throwing", (_, sub) => {
    expect(verify(level, sub)).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
  });

  it("accepts exactly MAX_TAPS taps", () => {
    // An even number of taps on one lantern cancel out.
    const taps = [...SOLUTION, ...new Array(MAX_TAPS - 2).fill([1, 0])];
    expect(run(taps)).toEqual({ ok: true });
  });

  it("check answers without zod: bad taps and too many", () => {
    const d = readLevel(DATA) as LightsData;
    expect(check(d, [[4, 0]])).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
    expect(check(d, ["x"])).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
    expect(check(d, null)).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
    expect(check(d, new Array(MAX_TAPS + 2).fill([0, 0]))).toEqual({
      ok: false,
      reason: "too-many-taps",
    });
  });
});

describe("lights level data", () => {
  const swap = (patch: Record<string, unknown>) => ({ ...DATA, ...patch });
  const dark = (w: number, h: number) =>
    Array.from({ length: h }, () => ".".repeat(w));
  const big = (w: number, h: number) => ({
    w,
    h,
    start: dark(w, h),
    target: ["*".repeat(w), ...dark(w, h - 1)],
  });

  it("accepts the test board, with or without maxTaps", () => {
    expect(schema.safeParse(DATA).success).toBe(true);
    expect(levelProblem(DATA)).toBeUndefined();
    expect(levelProblem(swap({ maxTaps: 1 }))).toBeUndefined();
    expect(levelProblem(swap({ maxTaps: MAX_TAPS }))).toBeUndefined();
    expect(levelProblem(big(MAX_COLS, MAX_ROWS))).toBeUndefined();
    expect(schema.safeParse(big(MAX_COLS, MAX_ROWS)).success).toBe(true);
  });

  it("rejects an unknown key", () => {
    expect(schema.safeParse(swap({ extra: 1 })).success).toBe(false);
    expect(verify(makeLevel(swap({ extra: 1 })), { taps: SOLUTION })).toEqual({
      ok: false,
      reason: "invalid-level",
    });
  });

  it.each([
    ["null", null],
    ["no start", swap({ start: undefined })],
    ["no target", swap({ target: undefined })],
    ["w does not match the rows", swap({ w: 3 })],
    ["h does not match the rows", swap({ h: 3 })],
    ["a short row", swap({ start: ["...", "...."] })],
    ["a missing row", swap({ target: ["****"] })],
    ["an extra row", swap({ start: ["....", "....", "...."] })],
    ["a bad character", swap({ start: ["..o.", "...."] })],
    ["0 and 1", swap({ start: ["0000", "0000"], target: ["1111", "0000"] })],
    ["a space", swap({ target: ["**. ", "*.**"] })],
    ["a row as an array", swap({ start: [[".", ".", ".", "."], "...."] })],
    ["start already the picture", swap({ start: DATA.target })],
    ["width 0", { w: 0, h: 1, start: [""], target: [""] }],
    ["too wide", big(MAX_COLS + 1, 2)],
    ["too tall", big(2, MAX_ROWS + 1)],
    ["maxTaps 0", swap({ maxTaps: 0 })],
    ["maxTaps negative", swap({ maxTaps: -2 })],
    ["maxTaps 1.5", swap({ maxTaps: 1.5 })],
    ["maxTaps as text", swap({ maxTaps: "4" })],
    ["maxTaps over MAX_TAPS", swap({ maxTaps: MAX_TAPS + 1 })],
  ])("rejects malformed data (%s)", (_, data) => {
    expect(schema.safeParse(data).success).toBe(false);
    expect(levelProblem(data)).toBeDefined();
    expect(verify(makeLevel(data), { taps: SOLUTION })).toEqual({
      ok: false,
      reason: "invalid-level",
    });
  });
});

describe("lights unique and solve", () => {
  // Riddle Garden's l-e01: a plus of lit lanterns, put out by one middle tap.
  const E01 = {
    w: 3,
    h: 3,
    start: [".*.", "***", ".*."],
    target: ["...", "...", "..."],
  };

  it("finds the one tap set of RG's l-e01", () => {
    expect(unique(E01)).toBe("unique");
    expect(solve(E01)).toEqual([[1, 1]]);
  });

  it("finds the test board's two taps", () => {
    expect(unique(DATA)).toBe("unique");
    expect(solve(DATA)).toEqual(SOLUTION);
  });

  it("says none for an unreachable picture", () => {
    // On a 1×2 strip every tap switches both lanterns.
    const strip = { w: 2, h: 1, start: [".."], target: ["*."] };
    expect(unique(strip)).toBe("none");
    expect(solve(strip)).toBeNull();
  });

  it("says none when the only tap set is longer than maxTaps", () => {
    expect(unique({ ...DATA, maxTaps: 1 })).toBe("none");
    expect(solve({ ...DATA, maxTaps: 1 })).toBeNull();
    expect(unique({ ...DATA, maxTaps: 2 })).toBe("unique");
  });

  it("says multiple when several tap sets reach the picture", () => {
    // On a 1×2 strip a tap on either lantern lights both.
    const strip = { w: 2, h: 1, start: [".."], target: ["**"] };
    expect(unique(strip)).toBe("multiple");
    expect(solve(strip)).toHaveLength(1);
  });

  it("says multiple even when only one tap set fits maxTaps", () => {
    // {1} and {0, 3, 4} both light the first three of five; the cap of 1
    // leaves only {1}, but the level still has two tap sets.
    const strip = { w: 5, h: 1, start: ["....."], target: ["***.."] };
    expect(unique({ ...strip, maxTaps: 1 })).toBe("multiple");
    expect(solve({ ...strip, maxTaps: 1 })).toEqual([[1, 0]]);
    expect(solve(strip)).toEqual([[1, 0]]);
  });

  it("says none for invalid data, without throwing", () => {
    for (const bad of [
      null,
      3,
      "x",
      {},
      { ...DATA, w: 0 },
      { ...E01, start: E01.target },
    ])
      expect(unique(bad)).toBe("none");
    expect(solve(null)).toBeNull();
  });

  it("matches a brute force over every tap subset on small boards", () => {
    // Deterministic pseudo-random boards (mulberry32).
    let seed = 7;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
    const rows = (w: number, h: number) =>
      Array.from({ length: h }, () =>
        Array.from({ length: w }, () => (rand() < 0.5 ? "*" : ".")).join(""),
      );
    const seen = new Set<string>();
    let boards = 0;
    for (let h = 1; h <= 5; h++)
      for (let w = 1; w <= 5; w++) {
        const n = w * h;
        if (n > 12) continue;
        for (let trial = 0; trial < 12; trial++) {
          const start = rows(w, h);
          const target = rows(w, h);
          if (start.join("") === target.join("")) continue;
          const maxTaps =
            trial % 3 === 0 ? 1 + Math.floor(rand() * n) : undefined;
          const d: LightsData = { w, h, start, target, maxTaps };
          // Every subset of the cells, as a tap list in reading order.
          const reaching: number[][] = [];
          for (let m = 0; m < 1 << n; m++) {
            const taps: number[] = [];
            for (let i = 0; i < n; i++) if (m & (1 << i)) taps.push(i);
            if (differ(replay(d, taps), lit(target)) === 0) reaching.push(taps);
          }
          const min = Math.min(...reaching.map((t) => t.length));
          const want =
            reaching.length === 0 || min > (maxTaps ?? MAX_TAPS)
              ? "none"
              : reaching.length === 1
                ? "unique"
                : "multiple";
          expect(unique(d), JSON.stringify(d)).toBe(want);
          const got = solve(d);
          if (want === "none") expect(got).toBeNull();
          else {
            expect(got).toHaveLength(min);
            const taps = (got ?? []).map(([x, y]) => [x, y]);
            expect(verify(makeLevel(d), { taps })).toEqual({ ok: true });
          }
          seen.add(want);
          boards++;
        }
      }
    // The singular sizes (1×2, 2×3, 1×5, 2×5, ...) really ran.
    expect([...seen].sort()).toEqual(["multiple", "none", "unique"]);
    expect(boards).toBeGreaterThan(100);
  });
});

describe("lights direct", () => {
  /** A dark picture, and the start that these taps turn into it. */
  const dark = (w: number, h: number, taps: number[]): LightsData => {
    const target = Array<string>(h).fill(".".repeat(w));
    const on = replay({ w, h, start: target, target }, taps);
    const start = target.map((_, y) =>
      on
        .slice(y * w, (y + 1) * w)
        .map((v) => (v ? "*" : "."))
        .join(""),
    );
    return { w, h, start, target };
  };

  it("holds for the easy level, not for the medium and the hard one", () => {
    expect([e01, m01, h01].map(({ data }) => direct(data))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("does not hold where the best tap may be the wrong one", () => {
    // Two opposite corners of a 3×3 board: taps on the other two corners and
    // in the middle bring as many lanterns right at first.
    const corners = dark(3, 3, [0, 8]);
    expect(unique(corners)).toBe("unique");
    expect(solve(corners)).toHaveLength(2);
    expect(direct(corners)).toBe(false);
  });

  it("does not hold where the best tap brings hardly more right than wrong", () => {
    // Three taps of a 4×5 board; only they are ever the best, by one lantern.
    const weak = {
      w: 4,
      h: 5,
      start: ["...*", ".**.", "..*.", "...*", "..**"],
      target: ["....", "....", "....", "....", "...."],
    };
    expect(unique(weak)).toBe("unique");
    expect(solve(weak)).toHaveLength(3);
    expect(direct(weak)).toBe(false);
  });

  it("takes three taps at most", () => {
    // Taps that do not meet: each is a plus by itself.
    const taps = [0, 3, 13, 16];
    expect(direct(dark(4, 5, taps.slice(0, 3)))).toBe(true);
    expect(unique(dark(4, 5, taps))).toBe("unique");
    expect(direct(dark(4, 5, taps))).toBe(false);
  });

  it("says no to several tap sets, and to no board", () => {
    const strip = { w: 2, h: 1, start: [".."], target: ["**"] };
    expect(direct(strip)).toBe(false);
    expect(direct(null)).toBe(false);
  });

  it("holds whichever of the best taps comes first", () => {
    let held = 0;
    for (let a = 0; a < 20; a++)
      for (let b = a + 1; b < 20; b++)
        for (let c = b + 1; c < 20; c++) {
          const d = dark(4, 5, [a, b, c]);
          if (!direct(d)) continue;
          held++;
          // Every order of best taps ends at the picture in three taps.
          const go = (taps: number[]): void => {
            const board = replay(d, taps);
            const wrong = differ(board, lit(d.target));
            expect(wrong === 0).toBe(taps.length === 3);
            if (wrong === 0) return;
            const after = board.map((_, i) =>
              differ(replay(d, [...taps, i]), lit(d.target)),
            );
            const least = Math.min(...after);
            for (const [i, n] of after.entries())
              if (n === least) go([...taps, i]);
          };
          go([]);
        }
    expect(held).toBeGreaterThan(5);
  });
});
