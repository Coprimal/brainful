import { describe, expect, it } from "vitest";
import e01 from "../../levels/blocks/k-e01.json";
import h01 from "../../levels/blocks/k-h01.json";
import m01 from "../../levels/blocks/k-m01.json";
import type { Level } from "../../src/core/level.ts";
import type { Rect } from "../../src/core/rect.ts";
import { direct, schema, unique, verify } from "../../src/core/types/blocks.ts";
import type { BlocksData } from "../../src/core/types/blocks-sim.ts";
import { check, levelProblem } from "../../src/core/types/blocks-sim.ts";
import {
  guessesOf,
  plainly,
  solve,
} from "../../src/core/types/blocks-solve.ts";

// A 4x4 board with exactly one solution, SOLUTION:
//   ABBC   . 4 . 3
//   ABBC   2 . . .
//   DDDC   . 3 . .
//   EEFF   . 2 2 .
const DATA = {
  w: 4,
  h: 4,
  clues: [
    { x: 1, y: 0, n: 4 },
    { x: 3, y: 0, n: 3 },
    { x: 0, y: 1, n: 2 },
    { x: 1, y: 2, n: 3 },
    { x: 1, y: 3, n: 2 },
    { x: 2, y: 3, n: 2 },
  ],
};
const r = (x: number, y: number, w: number, h: number): Rect => ({
  x,
  y,
  w,
  h,
});
const [A, B, C, D, E, F] = [
  r(0, 0, 1, 2),
  r(1, 0, 2, 2),
  r(3, 0, 1, 3),
  r(0, 2, 3, 1),
  r(0, 3, 2, 1),
  r(2, 3, 2, 1),
];
const SOLUTION = [A, B, C, D, E, F];
// Two 8s: the board splits in halves either across or down.
const HALVES = {
  w: 4,
  h: 4,
  clues: [
    { x: 0, y: 0, n: 8 },
    { x: 3, y: 3, n: 8 },
  ],
};
const level = (data: unknown) => ({ data }) as unknown as Level;
const at = (rects: unknown, data: unknown = DATA) =>
  verify(level(data), { rects }).reason;

describe("blocks verify", () => {
  it("accepts a valid tiling", () => {
    expect(verify(level(DATA), { rects: SOLUTION })).toEqual({ ok: true });
    // Order does not matter.
    expect(verify(level(DATA), { rects: [...SOLUTION].reverse() })).toEqual({
      ok: true,
    });
  });

  it("rejects a rect whose area differs from its clue", () => {
    // Rows 0 and 1 of A and B as two 3x1 rects: one clue each, area 3.
    expect(at([r(0, 0, 3, 1), r(0, 1, 3, 1), C, D, E, F])).toBe("area");
  });

  it("rejects a rect with two clues, or none", () => {
    // E and F as one 4x1 rect holding both 2s.
    expect(at([A, B, C, D, r(0, 3, 4, 1)])).toBe("two-clues");
    // D cut in two: (0,2) holds no clue; no-clue comes before area.
    expect(at([A, B, C, r(0, 2, 1, 1), r(1, 2, 2, 1), E, F])).toBe("no-clue");
  });

  it("rejects an overlap, then a gap", () => {
    expect(at([r(0, 0, 2, 2), B, C, D, E, F])).toBe("overlap");
    expect(at([A, B, C, D, E])).toBe("gap");
    expect(at([])).toBe("gap");
    // Overlap comes before the gap it leaves.
    expect(at([A, A])).toBe("overlap");
  });

  it("rejects a rect outside the board", () => {
    // In range for a 10x10 board, so it parses, but off a 4x4 one.
    expect(at([A, B, r(3, 0, 2, 3), D, E, F])).toBe("out-of-board");
    expect(at([...SOLUTION.slice(0, 5), r(7, 3, 1, 1)])).toBe("out-of-board");
    // check never throws on junk that verify would not let through.
    for (const junk of [null, "x", [null], [{ x: 0 }], [r(0, 0, 0, 1)]])
      expect(check(DATA, junk)).toEqual({ ok: false, reason: "out-of-board" });
  });

  it("rejects bad levels and submissions", () => {
    expect(
      verify(level({ ...DATA, extra: 1 }), { rects: SOLUTION }).reason,
    ).toBe("invalid-level");
    expect(verify(level({ w: 4, h: 4 }), { rects: SOLUTION }).reason).toBe(
      "invalid-level",
    );
    expect(verify(level(DATA), { rects: SOLUTION, extra: 1 }).reason).toBe(
      "invalid-submission",
    );
    expect(verify(level(DATA), {}).reason).toBe("invalid-submission");
    for (const bad of [
      { ...A, extra: 1 },
      { x: 0, y: 0, w: 1 },
      r(0, 0, 0, 2),
      r(0, 0, 11, 1),
      r(-1, 0, 1, 2),
      r(10, 0, 1, 2),
      r(0.5, 0, 1, 2),
      { ...A, x: "0" },
    ])
      expect(at([bad, ...SOLUTION.slice(1)])).toBe("invalid-submission");
    expect(at(Array(101).fill(A))).toBe("invalid-submission");
  });
});

describe("blocks schema", () => {
  it("rejects extra keys and out-of-range sizes", () => {
    expect(schema.safeParse(DATA).success).toBe(true);
    expect(schema.safeParse({ ...DATA, extra: 1 }).success).toBe(false);
    const clues = [{ ...DATA.clues[0], extra: 1 }, ...DATA.clues.slice(1)];
    expect(schema.safeParse({ ...DATA, clues }).success).toBe(false);
    const fill = (w: number, h: number) => ({
      w,
      h,
      clues: [{ x: 0, y: 0, n: w * h }],
    });
    expect(schema.safeParse(fill(10, 10)).success).toBe(true);
    for (const [w, h] of [
      [3, 4],
      [4, 3],
      [11, 4],
      [4, 11],
    ] as const)
      expect(schema.safeParse(fill(w, h)).success).toBe(false);
  });
});

describe("blocks levelProblem", () => {
  it("accepts a valid board", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(levelProblem(HALVES)).toBeUndefined();
  });

  it("rejects bad sizes and junk", () => {
    for (const w of [3, 11, 4.5, "4", undefined])
      expect(levelProblem({ ...DATA, w })).toMatch(/size must/);
    expect(levelProblem({ ...DATA, clues: [] })).toMatch(/need a clue/);
    expect(levelProblem({ w: 4, h: 4 })).toMatch(/need a clue/);
    expect(levelProblem(null)).toBeDefined();
    for (const c of [null, { x: 0, y: 0 }, { x: 0, y: 0, n: 0 }])
      expect(levelProblem({ ...DATA, clues: [c] })).toMatch(/bad clue/);
    expect(
      levelProblem({ w: 4, h: 4, clues: [{ x: 4, y: 0, n: 16 }] }),
    ).toMatch(/out of range/);
  });

  it("rejects a bad sum or two clues on one cell", () => {
    const more = DATA.clues.map((c, i) => (i === 0 ? { ...c, n: 5 } : c));
    expect(levelProblem({ ...DATA, clues: more })).toMatch(/add up/);
    expect(levelProblem({ ...DATA, clues: DATA.clues.slice(1) })).toMatch(
      /add up/,
    );
    const twice = [
      { x: 0, y: 0, n: 8 },
      { x: 0, y: 0, n: 8 },
    ];
    expect(levelProblem({ ...DATA, clues: twice })).toMatch(/one cell/);
  });
});

describe("blocks solver", () => {
  it("tells unique from multiple and none", () => {
    expect(unique(DATA)).toBe("unique");
    expect(unique(HALVES)).toBe("multiple");
    // A 7 fits no rectangle on a 4x4 board.
    const none = {
      w: 4,
      h: 4,
      clues: [
        { x: 0, y: 0, n: 7 },
        { x: 3, y: 3, n: 9 },
      ],
    };
    expect(levelProblem(none)).toBeUndefined();
    expect(unique(none)).toBe("none");
    expect(unique({ ...DATA, w: 3 })).toBe("none");
  });

  it("solves to the one solution, or null", () => {
    expect(solve(DATA)).toEqual(SOLUTION);
    const first = solve(HALVES);
    expect(first && verify(level(HALVES), { rects: first })).toEqual({
      ok: true,
    });
    expect(solve({ ...DATA, w: 3 })).toBeNull();
  });

  it("matches brute force on random 4x4 and 4x5 boards", () => {
    // mulberry32: a seeded PRNG, so the boards are the same on every run.
    let seed = 11;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pick = <T>(list: T[]): T =>
      list[Math.floor(rand() * list.length)] as T;
    // Every rect with its top-left at free cell i that covers only free cells.
    const rectsAt = (w: number, h: number, used: boolean[], i: number) => {
      const x = i % w;
      const y = Math.floor(i / w);
      const out: Rect[] = [];
      for (let rw = 1; x + rw <= w && !used[i + rw - 1]; rw++)
        for (let rh = 1; y + rh <= h; rh++) {
          const row = (y + rh - 1) * w + x;
          if (used.slice(row, row + rw).some(Boolean)) break;
          out.push(r(x, y, rw, rh));
        }
      return out;
    };
    const paint = (w: number, used: boolean[], q: Rect, v: boolean) => {
      for (let y = q.y; y < q.y + q.h; y++)
        for (let x = q.x; x < q.x + q.w; x++) used[y * w + x] = v;
    };
    // A random tiling (areas up to 6), one clue in a random cell of each rect.
    const randomBoard = (w: number, h: number): BlocksData => {
      const used = Array<boolean>(w * h).fill(false);
      const clues: BlocksData["clues"] = [];
      for (let i = used.indexOf(false); i !== -1; i = used.indexOf(false)) {
        const q = pick(rectsAt(w, h, used, i).filter((q) => q.w * q.h <= 6));
        paint(w, used, q, true);
        clues.push({
          x: q.x + Math.floor(rand() * q.w),
          y: q.y + Math.floor(rand() * q.h),
          n: q.w * q.h,
        });
      }
      return { w, h, clues };
    };
    // Every tiling whose rects each hold one clue, then judged by check.
    const tilingsOf = (d: BlocksData): Rect[][] => {
      const { w, h } = d;
      const clueAt = new Set(d.clues.map((c) => c.y * w + c.x));
      const clues = (q: Rect) => {
        let k = 0;
        for (let y = q.y; y < q.y + q.h; y++)
          for (let x = q.x; x < q.x + q.w; x++) if (clueAt.has(y * w + x)) k++;
        return k;
      };
      const used = Array<boolean>(w * h).fill(false);
      const tiling: Rect[] = [];
      const found: Rect[][] = [];
      const go = (): void => {
        const i = used.indexOf(false);
        if (i === -1) {
          if (check(d, tiling).ok) found.push([...tiling]);
          return;
        }
        for (const q of rectsAt(w, h, used, i)) {
          if (clues(q) !== 1) continue;
          paint(w, used, q, true);
          tiling.push(q);
          go();
          tiling.pop();
          paint(w, used, q, false);
        }
      };
      go();
      return found;
    };
    const seen = new Set<string>();
    for (let k = 0; k < 60; k++) {
      const data = randomBoard(4, k % 2 === 0 ? 4 : 5);
      // Every third board swaps two clue numbers: the sum stays, the
      // tiling it came from usually breaks.
      const p = data.clues[0];
      const q = data.clues.at(-1);
      if (k % 3 === 0 && p && q) [p.n, q.n] = [q.n, p.n];
      expect(levelProblem(data)).toBeUndefined();
      const tilings = tilingsOf(data);
      const n = tilings.length;
      const want = n === 0 ? "none" : n === 1 ? "unique" : "multiple";
      expect(unique(data)).toBe(want);
      seen.add(want);
      const first = solve(data);
      expect(first !== null).toBe(n > 0);
      // What the plain steps draw is in every solution.
      if (direct(data)) expect(n).toBe(1);
      const { rects } = plainly(data);
      for (const tiling of tilings)
        expect(tiling).toEqual(expect.arrayContaining(rects));
      if (first !== null)
        expect(verify(level(data), { rects: first })).toEqual({ ok: true });
    }
    expect([...seen].sort()).toEqual(["multiple", "none", "unique"]);
  });
});

describe("blocks direct", () => {
  it("holds for the easy level, not for the medium and the hard one", () => {
    expect([e01, m01, h01].map(({ data }) => direct(data))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("stops early on the medium and the hard level, with no wrong rectangle", () => {
    for (const { data } of [m01, h01]) {
      const { rects } = plainly(data);
      expect(rects.length).toBeGreaterThan(0);
      expect(rects.length).toBeLessThan(data.clues.length);
      expect(unique(data)).toBe("unique");
      expect(solve(data)).toEqual(expect.arrayContaining(rects));
    }
  });

  it("does not hold for a board of easy size that needs a guess", () => {
    const clues = [
      { x: 1, y: 0, n: 3 },
      { x: 3, y: 0, n: 2 },
      { x: 0, y: 1, n: 4 },
      { x: 2, y: 2, n: 2 },
      { x: 3, y: 2, n: 2 },
      { x: 1, y: 3, n: 2 },
      { x: 2, y: 3, n: 1 },
    ];
    expect(unique({ w: 4, h: 4, clues })).toBe("unique");
    expect(direct({ w: 4, h: 4, clues })).toBe(false);
    expect(guessesOf({ w: 4, h: 4, clues })).toBe(2);
  });

  it("says no to two solutions, to none, and to no board", () => {
    expect(direct(HALVES)).toBe(false);
    expect(direct({ ...DATA, w: 3 })).toBe(false);
    const clues = [
      { x: 0, y: 0, n: 7 },
      { x: 3, y: 3, n: 9 },
    ];
    expect(direct({ w: 4, h: 4, clues })).toBe(false);
    expect(direct(null)).toBe(false);
  });
});
