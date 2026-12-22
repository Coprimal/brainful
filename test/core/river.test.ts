import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/river.ts";
import { levelProblem } from "../../src/core/types/river-sim.ts";
import { shortest } from "../../src/core/types/river-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const CLASSIC = {
  who: ["man", "wolf", "goat", "cabbage"],
  rowers: ["man"],
  boat: 2,
  unsafe: [
    ["wolf", "goat"],
    ["goat", "cabbage"],
  ],
};
const TRIPS = [
  ["man", "goat"],
  ["man"],
  ["man", "wolf"],
  ["goat", "man"],
  ["man", "cabbage"],
  ["man"],
  ["man", "goat"],
];

describe("river verify", () => {
  const reason = (trips: unknown) => verify(level(CLASSIC), { trips });

  it("accepts a way across and the computed one", () => {
    expect(reason(TRIPS)).toEqual({ ok: true });
    expect(verify(level(CLASSIC), solution(CLASSIC)).ok).toBe(true);
    expect(solution(CLASSIC)?.trips).toHaveLength(7);
  });

  it("refuses a trip that breaks a rule", () => {
    for (const [trips, why] of [
      [[["goat"]], "no-rower"],
      [[["man", "wolf"]], "unsafe"],
      [[["man", "goat"], ["man"], ["man", "wolf"], ["man"]], "unsafe"],
      [
        [
          ["man", "goat"],
          ["man", "wolf"],
        ],
        "not-here",
      ],
      [[["man", "dog"]], "not-here"],
      [[["man", "goat", "wolf"]], "full"],
      [[["man", "man"]], "twice-in-boat"],
      [[[]], "empty"],
      [TRIPS.slice(0, -2), "not-across"],
      [[["man", "horse"]], "invalid-submission"],
      [[null], "invalid-submission"],
      [Array(201).fill(["man"]), "invalid-submission"],
    ] as const)
      expect(reason(trips), why).toEqual({ ok: false, reason: why });
  });
});

describe("river levels", () => {
  it("refuses data that is no level", () => {
    for (const [change, problem] of [
      [{ who: ["man"] }, "bad-who"],
      [{ who: ["man", "man"] }, "bad-who"],
      [{ who: ["man", "horse"] }, "bad-who"],
      [{ rowers: [] }, "bad-rowers"],
      [{ rowers: ["woman"] }, "bad-rowers"],
      [{ boat: 1 }, "bad-boat"],
      [{ boat: 5 }, "bad-boat"],
      [{ unsafe: [["man", "goat"]] }, "bad-pairs"],
      [{ unsafe: [["goat", "goat"]] }, "bad-pairs"],
      [{ unsafe: [["goat", "cat"]] }, "bad-pairs"],
      [
        {
          unsafe: [
            ["wolf", "goat"],
            ["goat", "wolf"],
          ],
        },
        "bad-pairs",
      ],
    ] as const) {
      const data = { ...CLASSIC, ...change };
      expect(levelProblem(data)).toBe(problem);
      expect(schema.safeParse(data).success).toBe(false);
      expect(solution(data)).toBeNull();
      expect(direct(data)).toBe(false);
    }
    expect(levelProblem(null)).toBe("not-an-object");
  });
});

describe("river search", () => {
  it("goes on from anywhere, and says when there is no way", () => {
    const d = schema.parse(CLASSIC);
    // The goat is across and the man is back.
    expect(shortest(d, { far: 0b0100, boat: 0 })).toHaveLength(5);
    const never = {
      ...CLASSIC,
      unsafe: [...CLASSIC.unsafe, ["wolf", "cabbage"]],
    };
    expect(schema.safeParse(never).success).toBe(true);
    expect(solution(never)).toBeNull();
  });

  it("calls a way plain when nobody has to be taken back", () => {
    expect(direct({ ...CLASSIC, unsafe: [["wolf", "goat"]] })).toBe(true);
    expect(direct(CLASSIC)).toBe(false);
  });
});
