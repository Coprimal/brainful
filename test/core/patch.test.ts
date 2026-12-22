import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { turned } from "../../src/core/pieces.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/patch.ts";
import { check, levelProblem } from "../../src/core/types/patch-sim.ts";
import { complete } from "../../src/core/types/patch-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
/** A 3 x 3 square of a corner, a bar and a square block; the bar lies down. */
const SQUARE = {
  rows: ["###", "###", "###"],
  pieces: [["##", "##"], ["##"], ["###"]],
};
const PLACE = [
  { rot: 0, x: 0, y: 0 },
  { rot: 1, x: 2, y: 0 },
  { rot: 0, x: 0, y: 2 },
];

describe("patch turns", () => {
  it("go clockwise", () => {
    const L = ["#.", "#.", "##"];
    expect(turned(L, 1)).toEqual(["###", "#.."]);
    expect(turned(L, 2)).toEqual(["##", ".#", ".#"]);
    expect(turned(L, 3)).toEqual(["..#", "###"]);
  });
});

describe("patch verify", () => {
  it("accepts any way to fill the outline", () => {
    expect(verify(level(SQUARE), { place: PLACE })).toEqual({ ok: true });
    expect(verify(level(SQUARE), solution(SQUARE))).toEqual({ ok: true });
  });

  it("refuses an overlap, a piece outside and one left out", () => {
    const [a, b, c] = PLACE;
    const reason = (place: unknown) => verify(level(SQUARE), { place }).reason;
    expect(reason([a, { ...b, x: 1 }, c])).toBe("overlap");
    expect(reason([a, { ...b, rot: 0 }, c])).toBe("outside");
    expect(reason([a, { ...b, y: 7 }, c])).toBe("outside");
    expect(reason([a, b])).toBe("piece-count");
    expect(reason([a, { ...b, rot: 4 }, c])).toBe("invalid-submission");
    expect(reason([a, { ...b, flip: true }, c])).toBe("invalid-submission");
    expect(reason([a, null, c])).toBe("invalid-submission");
  });

  it("refuses a hole in the outline", () => {
    const ring = {
      rows: ["###", "#.#", "###"],
      pieces: [["###"], ["#.#", "###"]],
    };
    const top = { rot: 0, x: 0, y: 0 };
    expect(check(ring, [top, { rot: 0, x: 0, y: 1 }]).ok).toBe(true);
    expect(check(ring, [{ ...top, y: 1 }, top]).reason).toBe("outside");
  });
});

describe("patch level guard", () => {
  it("names what is wrong", () => {
    const rows = ["##", "##"];
    const cases: [string, unknown][] = [
      ["not-an-object", null],
      ["bad-outline", { rows: [], pieces: [] }],
      ["bad-outline", { rows: ["##", "#"], pieces: [] }],
      ["bad-outline", { rows: ["#########"], pieces: [] }],
      ["bad-outline", { rows: ["#x"], pieces: [] }],
      ["loose-outline", { rows: ["#.", "#."], pieces: [] }],
      ["piece-count", { rows, pieces: [["##", "##"]] }],
      ["bad-piece", { rows, pieces: [["##"], ["#####"]] }],
      ["loose-piece", { rows, pieces: [["##"], ["##", ".."]] }],
      ["broken-piece", { rows, pieces: [["##"], ["#.#"]] }],
      ["area", { rows, pieces: [["##"], ["#"]] }],
    ];
    for (const [problem, data] of cases) {
      expect(levelProblem(data)).toBe(problem);
      expect(schema.safeParse(data).success).toBe(false);
      expect(solution(data)).toBeNull();
      expect(direct(data)).toBe(false);
    }
    expect(levelProblem(SQUARE)).toBeNull();
  });
});

describe("patch complete", () => {
  it("fills the rest, says when that can't be done or the steps run out", () => {
    const [a, , c] = PLACE;
    expect(complete(SQUARE, [a ?? null, null, c ?? null])).toEqual(PLACE);
    // The bar in the middle row leaves no room for the block
    const middle = [null, null, { rot: 0, x: 0, y: 1 }];
    expect(complete(SQUARE, middle)).toBe("none");
    expect(complete(SQUARE, [], { left: 2 })).toBe("unknown");
    // The right area, but no way to fit
    const no = { rows: ["###", "#.#"], pieces: [["###"], ["##"]] };
    expect(levelProblem(no)).toBeNull();
    expect(solution(no)).toBeNull();
  });
});

describe("patch direct", () => {
  it("takes a few pieces that need no turn and no guess", () => {
    expect(direct(SQUARE)).toBe(false);
    const upright = { ...SQUARE, pieces: [["##", "##"], ["#", "#"], ["###"]] };
    // Any of them may go into any corner: a guess
    expect(direct(upright)).toBe(false);
    // A box whose top left corner is bare
    const step = {
      rows: [".##", "###"],
      pieces: [
        [".#", "##"],
        ["#", "#"],
      ],
    };
    expect(direct(step)).toBe(true);
    const five = {
      rows: ["#####", "#####"],
      pieces: Array(5).fill(["#", "#"]),
    };
    expect(direct(five)).toBe(false);
  });
});
