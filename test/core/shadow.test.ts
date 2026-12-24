import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  type ShadowData,
  schema,
  solution,
  verify,
} from "../../src/core/types/shadow.ts";
import {
  type Board,
  capOf,
  count,
  fits,
  fullest,
  levelProblem,
  parseBoard,
  shadowsOf,
  startOf,
} from "../../src/core/types/shadow-sim.ts";
import { fewest, nearest } from "../../src/core/types/shadow-solve.ts";

// Boards written here only, never a real level's.

/** One column and one row want 3, one of each wants 2: five cubes on top. */
const PAIRS: ShadowData = {
  plan: ["###", "##.", "###"],
  front: [3, 1, 2],
  side: [1, 3, 2],
};

const level = (data: unknown) => ({ data }) as unknown as Level;

function random(seed: number) {
  let s = seed;
  return (below: number) => {
    s = (s * 48_271) % 2_147_483_647;
    return s % below;
  };
}

/** The level of a random building, or null when it is none. */
function boardFrom(roll: (n: number) => number, n: number): Board | null {
  const built = Array.from({ length: n * n }, () => roll(4) > 0);
  const top = Math.min(n, 4);
  const heights = built.map((b) => (b ? 1 + roll(top) : 0));
  const text = built.map((b) => (b ? "#" : ".")).join("");
  return parseBoard({
    plan: Array.from({ length: n }, (_, y) => text.slice(y * n, y * n + n)),
    ...shadowsOf(n, heights),
  });
}

/** Every building with the fewest cubes, by trying them all. */
function allFewest(board: Board): number[][] {
  let best: number[][] = [];
  let least = Number.POSITIVE_INFINITY;
  const h = startOf(board);
  const go = (i: number) => {
    if (i === h.length) {
      const sum = count(h);
      if (sum > least || !fits(board, h)) return;
      if (sum < least) best = [];
      least = sum;
      best.push([...h]);
      return;
    }
    if (!board.marked[i]) return go(i + 1);
    for (let v = 1; v <= capOf(board, i); v++) {
      h[i] = v;
      go(i + 1);
    }
    h[i] = 1;
  };
  go(0);
  return best;
}

describe("shadow verify", () => {
  it("accepts its own solution", () => {
    expect(schema.safeParse(PAIRS).success).toBe(true);
    const found = solution(PAIRS);
    expect(found).toEqual({ heights: ["111", "31.", "112"] });
    expect(verify(level(PAIRS), found)).toEqual({ ok: true });
  });

  it("refuses a wrong shadow, a cube too many and a broken plan", () => {
    const reason = (...heights: string[]) =>
      verify(level(PAIRS), { heights }).reason;
    expect(reason("111", "21.", "112")).toBe("wrong-shadow");
    expect(reason("111", "31.", "212")).toBe("too-many-cubes");
    expect(reason("111", "311", "112")).toBe("invalid-submission");
    expect(reason("111", "3..", "112")).toBe("invalid-submission");
    expect(reason("111", "310", "112")).toBe("invalid-submission");
  });

  it("refuses levels nobody can build, and one that is solved", () => {
    const front = [1, 1, 1];
    const plan = ["###", "###", "###"];
    expect(levelProblem({ ...PAIRS, front })).toBe("no-building");
    const empty = ["#.#", "#.#", "#.#"];
    expect(levelProblem({ ...PAIRS, plan: empty })).toBe("no-building");
    expect(levelProblem({ plan, front, side: front })).toBe("solved-at-start");
    expect(levelProblem({ ...PAIRS, side: [1, 4, 2] })).toBe("bad-height");
  });
});

describe("shadow solve", () => {
  it("finds the nearest of the buildings with the fewest cubes", () => {
    const roll = random(3);
    const away = (a: readonly number[], b: readonly number[]) =>
      a.reduce((sum, v, i) => sum + Math.abs(v - (b[i] ?? 0)), 0);
    let seen = 0;
    while (seen < 150) {
      const board = boardFrom(roll, 3);
      if (!board) continue;
      seen++;
      const all = allFewest(board);
      const now = startOf(board).map((h) => (h ? 1 + roll(3) : 0));
      const found = nearest(board, now);
      expect(all).toContainEqual(found);
      expect(away(found, now)).toBe(Math.min(...all.map((a) => away(a, now))));
      expect(fewest(board)).toBe(count(found));
    }
  });

  it("is quick on the largest board", () => {
    const data = {
      plan: Array.from({ length: 5 }, () => "#####"),
      front: [4, 4, 4, 4, 4],
      side: [4, 4, 4, 4, 4],
    };
    const board = parseBoard(data) as Board;
    const before = performance.now();
    expect(fewest(board)).toBe(25 + 5 * 3);
    nearest(board, fullest(board));
    expect(performance.now() - before).toBeLessThan(200);
  });
});

describe("shadow direct", () => {
  it("takes boards where every crossing is right", () => {
    expect(direct(PAIRS)).toBe(true);
    // Two of each want 3, and the corner taken first leaves the others apart.
    const trap = { plan: ["##.", "#..", "..#"], front: [3, 3, 1] };
    expect(direct({ ...trap, side: [3, 3, 1] })).toBe(false);
    // A row wants 2 and no column does.
    const plan = ["###", "###", "###"];
    expect(direct({ plan, front: [3, 1, 1], side: [3, 2, 1] })).toBe(false);
  });
});
