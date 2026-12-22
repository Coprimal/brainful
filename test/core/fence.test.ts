import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/fence.ts";
import {
  type Board,
  check,
  edgesOf,
  levelProblem,
  linesOf,
  parseRows,
} from "../../src/core/types/fence-sim.ts";
import { solve } from "../../src/core/types/fence-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const E01 = { rows: ["..223", "2.212", "11322", ".2.31", "32.1."] };

/** Every closed loop on a board, each once: the lines from its first dot. */
function allLoops(b: Board): boolean[][] {
  const out: boolean[][] = [];
  const on = b.ends.map(() => false);
  const used = new Set<number>();
  const go = (start: number, first: number, dot: number) => {
    for (const e of b.at[dot] ?? []) {
      if (on[e]) continue;
      const [p, q] = b.ends[e] as [number, number];
      const to = p === dot ? q : p;
      if (to < start || used.has(to)) continue;
      on[e] = true;
      // Each loop is walked both ways round: keep the one that ends lower.
      if (to === start) {
        if (e < first) out.push(on.slice());
      } else {
        used.add(to);
        go(start, first < 0 ? e : first, to);
        used.delete(to);
      }
      on[e] = false;
    }
  };
  for (const start of b.at.keys()) go(start, -1, start);
  return out;
}

describe("fence verify", () => {
  it("accepts the solver's own loop", () => {
    expect(verify(level(E01), solution(E01))).toEqual({ ok: true });
  });

  it("rejects two separate loops that satisfy every number", () => {
    const data = { rows: [".11.", "....", "....", "...."] };
    const h = ["1001", "1001", "0000", "0000", "0000"];
    const v = ["11011", "00000", "00000", "00000"];
    expect(verify(level(data), { h, v }).reason).toBe("many-loops");
  });

  it("rejects ends, wrong numbers, no line and a wrong shape", () => {
    const data = { rows: ["3...", "....", "....", "...."] };
    const none = Array(4).fill("0000");
    const v = ["11000", "00000", "00000", "00000"];
    const reason = (edges: unknown) => verify(level(data), edges).reason;
    expect(reason({ h: ["1000", ...none], v })).toBe("open-loop");
    expect(reason({ h: ["1000", "1000", ...none.slice(1)], v })).toBe(
      "numbers",
    );
    const empty = Array(4).fill("00000");
    expect(reason({ h: ["0000", ...none], v: empty })).toBe("no-loop");
    expect(reason({ h: none, v })).toBe("invalid-submission");
    expect(reason(null)).toBe("invalid-submission");
  });
});

describe("fence levels", () => {
  it("refuses bad sizes and numbers", () => {
    expect(levelProblem(E01)).toBeUndefined();
    expect(levelProblem(null)).toBeDefined();
    for (const rows of [
      ["333", "333", "333"],
      ["3...", "....", "....", "..."],
      ["4...", "....", "....", "...."],
      Array(11).fill("3..."),
    ])
      expect(levelProblem({ rows })).toMatch(/rows/);
    expect(levelProblem({ rows: Array(4).fill("0...") })).toMatch(/number/);
    expect(schema.safeParse({ ...E01, extra: 1 }).success).toBe(false);
  });

  it("counts what trying every loop counts", () => {
    const b = parseRows(Array(4).fill("....")) as Board;
    const loops = allLoops(b);
    expect(loops.length).toBe(9349); // the known number for 5 x 5 dots
    const counts = loops.map((on) => b.around.map((s) => linesOf(on, s)));
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const seen = new Set<string>();
    for (let k = 0; k < 150; k++) {
      const goal = counts[rand(loops.length)] as number[];
      const clues = goal.map((n) => (n > 3 || rand(3) === 0 ? -1 : n));
      // Now and then a number no loop may have.
      if (k % 5 === 0) clues[rand(16)] = rand(4);
      const text = clues.map((c) => (c < 0 ? "." : c)).join("");
      const rows = [0, 4, 8, 12].map((i) => text.slice(i, i + 4));
      if (levelProblem({ rows })) continue;
      const n = counts.filter((c) =>
        clues.every((want, i) => want < 0 || c[i] === want),
      ).length;
      const want = n > 1 ? "multiple" : n === 1 ? "unique" : "none";
      expect(unique({ rows }), text).toBe(want);
      expect(check({ rows }, solve({ rows })).ok).toBe(n > 0);
      seen.add(want);
    }
    expect([...seen].sort()).toEqual(["multiple", "none", "unique"]);
    expect(edgesOf(b, loops[0] as boolean[]).h).toHaveLength(5);
  });

  it("never answers wrong when it runs out of steps", () => {
    for (const budget of [1, 50, 200, 400])
      expect(["unknown", "unique"]).toContain(unique(E01, budget));
    expect(unique(E01, 1)).toBe("unknown");
    expect(solve(E01, 1)).toBeNull();
  });
});
