import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import type { Cell } from "../../src/core/pieces.ts";
import { cellsOf } from "../../src/core/pieces.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/mirror.ts";
import { levelProblem, linesOf } from "../../src/core/types/mirror-sim.ts";
import { complete } from "../../src/core/types/mirror-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const at = (x: number, y: number, rot = 0) => ({ rot, x, y });
const lines = (...rows: string[]) => linesOf(cellsOf(rows)).join(" ");
/** A corner and its mirror image. */
const HALVES = {
  w: 5,
  h: 5,
  pieces: [
    [".#", "##"],
    ["#.", "##"],
  ],
};

describe("mirror lines", () => {
  it("stand, lie flat and go across", () => {
    expect(lines(".#.", "###")).toBe("|");
    expect(lines("#.", "##", "#.")).toBe("-");
    expect(lines("#.", "##")).toBe("/");
    expect(lines(".#", "##")).toBe("\\");
    expect(lines("##", "##")).toBe("| - \\ /");
    expect(lines("###")).toBe("| -");
  });

  it("are not there for a shape that only looks the same turned", () => {
    expect(lines(".##", "##.")).toBe("");
    expect(lines("##.", ".#.", ".##")).toBe("");
    expect(lines("#..", "###")).toBe("");
  });

  it("do not depend on where the shape lies", () => {
    const cells = cellsOf([".#.", "###"]).map(([x, y]): Cell => [x + 4, y + 2]);
    expect(linesOf(cells)).toEqual(["|"]);
  });
});

describe("mirror verify", () => {
  const reason = (data: unknown, ...place: unknown[]) =>
    verify(level(data), { place }).reason;

  it("accepts every shape with a line, and the solution", () => {
    expect(verify(level(HALVES), { place: [at(0, 0), at(2, 0)] }).ok).toBe(
      true,
    );
    expect(verify(level(HALVES), { place: [at(2, 3), at(0, 3)] }).ok).toBe(
      true,
    );
    expect(verify(level(HALVES), solution(HALVES))).toEqual({ ok: true });
  });

  it("refuses an overlap, a piece off the board, one left out", () => {
    expect(reason(HALVES, at(0, 0), at(1, 0))).toBe("overlap");
    expect(reason(HALVES, at(0, 0), at(4, 0))).toBe("outside");
    expect(reason(HALVES, at(0, 0))).toBe("piece-count");
    expect(reason(HALVES, at(0, 0), null)).toBe("invalid-submission");
    expect(reason(HALVES, at(0, 0), at(2, 0, 4))).toBe("invalid-submission");
  });

  it("refuses pieces with a gap, or that touch at a corner only", () => {
    // Both have a line, but are no one shape.
    expect(reason(HALVES, at(0, 0), at(3, 0))).toBe("apart");
    const squares = { ...HALVES, pieces: [["#"], ["#"]] };
    expect(reason(squares, at(0, 0), at(1, 1))).toBe("apart");
  });

  it("refuses an S, which looks the same turned but has no line", () => {
    const bars = { ...HALVES, pieces: [["##"], ["##"]] };
    expect(reason(bars, at(0, 1), at(1, 0))).toBe("no-line");
    expect(verify(level(bars), { place: [at(0, 1), at(0, 0)] }).ok).toBe(true);
  });
});

describe("mirror level guard", () => {
  it("names what is wrong", () => {
    const cases: [string, unknown][] = [
      ["not-an-object", null],
      ["bad-board", { ...HALVES, w: 9 }],
      ["bad-board", { ...HALVES, h: "5" }],
      ["piece-count", { ...HALVES, pieces: [["#"]] }],
      ["piece-count", { ...HALVES, pieces: Array(5).fill(["#"]) }],
      ["bad-piece", { ...HALVES, pieces: [["#"], ["#####"]] }],
      ["loose-piece", { ...HALVES, pieces: [["#"], ["#."]] }],
      ["broken-piece", { ...HALVES, pieces: [["#"], ["#.#"]] }],
      ["area", { w: 4, h: 4, pieces: Array(3).fill(["####", "##.."]) }],
    ];
    for (const [problem, data] of cases) {
      expect(levelProblem(data)).toBe(problem);
      expect(schema.safeParse(data).success).toBe(false);
      expect(solution(data)).toBeNull();
      expect(direct(data)).toBe(false);
    }
    expect(levelProblem(HALVES)).toBeNull();
  });
});

describe("mirror complete", () => {
  it("adds the rest, says when that can't be done or the steps run out", () => {
    expect(complete(HALVES, [at(1, 1), null])).toEqual([at(1, 1), at(3, 1)]);
    // Side by side is off the board here: on the other side, then.
    expect(complete(HALVES, [at(3, 1), null])).toEqual([at(3, 1), at(1, 1)]);
    expect(complete(HALVES, [], { left: 2 })).toBe("unknown");
    // Every piece placed, but no line.
    expect(complete(HALVES, [at(0, 0), at(2, 1)])).toBe("none");
  });

  it("fits the shape on a board that is not square", () => {
    const flat = { w: 8, h: 4, pieces: [["#", "#", "#", "#"], ["####"]] };
    expect(verify(level(flat), solution(flat))).toEqual({ ok: true });
  });
});

describe("mirror direct", () => {
  it("takes two pieces that need no turn, with more than one way", () => {
    expect(direct(HALVES)).toBe(true);
    // The same corner twice has to be turned.
    const same = {
      ...HALVES,
      pieces: [
        ["#..", "###"],
        ["#..", "###"],
      ],
    };
    expect(solution(same)).not.toBeNull();
    expect(direct(same)).toBe(false);
    expect(direct({ ...HALVES, pieces: [["#"], ["#"], ["#"]] })).toBe(false);
  });
});
