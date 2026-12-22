import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/slide.ts";
import {
  type Board,
  isSolved,
  levelProblem,
  MAX_MOVES,
  nextTo,
  reachable,
  slide,
} from "../../src/core/types/slide-sim.ts";
import { inStages, nearest } from "../../src/core/types/slide-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const inOrder = (n: number): Board =>
  Array.from({ length: n }, (_, i) => (i + 1) % n);
/** A board and how far from done it is, for every board that can be solved. */
function every(w: number, h: number): Map<string, [Board, number]> {
  const all = new Map([[inOrder(w * h).join(), [inOrder(w * h), 0]]]) as Map<
    string,
    [Board, number]
  >;
  for (const [board, far] of all.values())
    for (const [c, tile] of board.entries()) {
      if (!nextTo(w, c, board.indexOf(0))) continue;
      const next = slide(board, w, tile) as Board;
      if (!all.has(next.join())) all.set(next.join(), [next, far + 1]);
    }
  return all;
}
const play = (board: Board, w: number, moves: readonly number[]) =>
  moves.reduce<Board>((b, tile) => slide(b, w, tile) as Board, board);

const WIDE = {
  rows: [
    [1, 6, 2, 4],
    [5, 0, 3, 8],
    [9, 10, 7, 11],
    [13, 14, 15, 12],
  ],
};

describe("slide verify", () => {
  it("accepts the solution", () => {
    expect(verify(level(WIDE), solution(WIDE))).toEqual({ ok: true });
  });

  it("refuses a tile that is not beside the gap, and an unfinished board", () => {
    const { moves } = solution(WIDE) as { moves: number[] };
    const reason = (m: unknown) => verify(level(WIDE), { moves: m }).reason;
    expect(reason([1, ...moves])).toBe("not-beside-gap");
    expect(reason([12])).toBe("not-beside-gap");
    expect(reason(moves.slice(0, -1))).toBe("not-in-order");
    expect(reason([])).toBe("not-in-order");
    expect(reason([0])).toBe("invalid-submission");
    expect(reason([16])).toBe("invalid-submission");
    expect(reason(Array(MAX_MOVES + 1).fill(6))).toBe("invalid-submission");
    expect(reason("6")).toBe("invalid-submission");
  });
});

describe("slide level guard", () => {
  it("names what is wrong", () => {
    const cases: [string, unknown][] = [
      ["not-an-object", null],
      ["size", {}],
      ["size", { rows: [[1, 2, 0]] }],
      ["size", { rows: [[1, 2], [3]] }],
      [
        "size",
        {
          rows: [
            [1, 2, 3, 4, 0],
            [5, 6, 7, 8, 9],
          ],
        },
      ],
      [
        "not-each-tile-once",
        {
          rows: [
            [1, 1],
            [2, 0],
          ],
        },
      ],
      [
        "not-each-tile-once",
        {
          rows: [
            [1, 2],
            [4, 0],
          ],
        },
      ],
      [
        "already-solved",
        {
          rows: [
            [1, 2],
            [3, 0],
          ],
        },
      ],
      // The last two tiles swapped: the famous board nobody can solve
      [
        "unsolvable",
        {
          rows: [
            [1, 2, 3],
            [4, 5, 6],
            [8, 7, 0],
          ],
        },
      ],
    ];
    for (const [problem, data] of cases) {
      expect(levelProblem(data)).toBe(problem);
      expect(schema.safeParse(data).success).toBe(false);
      expect(solution(data)).toBeNull();
      expect(direct(data)).toBe(false);
    }
    expect(levelProblem(WIDE)).toBeNull();
  });

  it("tells every board of 3 x 2 that can be solved from the others", () => {
    const can = every(3, 2);
    expect(can.size).toBe(360);
    const go = (board: number[]) => {
      if (board.length === 6) {
        expect(reachable(board, 3)).toBe(can.has(board.join()));
        return;
      }
      for (let t = 0; t < 6; t++) if (!board.includes(t)) go([...board, t]);
    };
    go([]);
  });
});

describe("slide ways to the end", () => {
  it.each([
    [2, 2],
    [3, 2],
    [2, 3],
    [4, 2],
  ])("are found on boards of %i x %i", (w, h) => {
    let k = 0;
    for (const [board, far] of every(w, h).values()) {
      // All of the small boards, and one in ten of the 20,160 of 4 x 2
      if (w === 4 && k++ % 10 > 0) continue;
      const moves = inStages(board, w);
      expect(moves && isSolved(play(board, w, moves))).toBe(true);
      if (far <= 6) expect(nearest(board, w, 6)).toHaveLength(far);
    }
  });
});

describe("slide direct", () => {
  it("takes a few moves that each slide a tile home", () => {
    const rows = (s: string) => ({
      rows: s.split("/").map((r) => [...r].map(Number)),
    });
    expect(direct(rows("123/745/086"))).toBe(true);
    expect(direct(rows("413/025/786"))).toBe(true);
    // The same way, but six moves
    expect(direct(rows("413/725/086"))).toBe(false);
    // The gap comes to its corner while 1, 2 and 4 are still out of place
    expect(direct(rows("240/163/758"))).toBe(false);
  });
});
