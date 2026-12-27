import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { direct, flaw, solution, verify } from "../../src/core/types/pin.ts";
import {
  boardOf,
  levelProblem,
  type PinData,
  pull,
} from "../../src/core/types/pin-sim.ts";
import { keyOf, study } from "../../src/core/types/pin-solve.ts";

const EASY: PinData = {
  things: [".w.", ".ga", ".f."],
  pins: [".d.", ".dl", ".d."],
  basket: 1,
};
const MEDIUM: PinData = {
  things: ["a.g", ".f.", ".fw"],
  pins: ["r.l", ".R.", ".dl"],
  basket: 1,
};
const HARD: PinData = {
  things: ["ww.", "g.g", ".ff", "af."],
  pins: ["dr.", "r.l", ".dl", "rd."],
  basket: 1,
};
/** Of the How to play animation. */
const DEMO: PinData = {
  things: ["..w", ".ag", "..f"],
  pins: ["..l", ".rd", "..l"],
  basket: 1,
};

describe("pin verify", () => {
  const tried = (pulls: unknown) =>
    verify({ data: MEDIUM } as unknown as Level, { pulls });

  it("accepts the pulls it computes", () => {
    expect(solution(MEDIUM)).toEqual({ pulls: [1, 3, 0, 5] });
    expect(tried([1, 3, 0, 5])).toEqual({ ok: true });
  });

  it("refuses a loss, an unfinished game and a pull that can't be made", () => {
    for (const [pulls, reason] of [
      [[0], "burnt"],
      [[4], "basket"],
      // Water that fell into the basket before does not save it.
      [[1, 2, 3, 5, 4], "basket"],
      [[3, 0, 5], "short"],
      [[1, 3, 0], "not-solved"],
      [[1, 1, 3, 0, 5], "refused"],
      [[1, 3, 0, 5, 2], "refused"],
      [[6], "refused"],
      [[10], "invalid-submission"],
      [[0.5], "invalid-submission"],
      [Array(11).fill(1), "invalid-submission"],
      [null, "invalid-submission"],
    ])
      expect(tried(pulls), JSON.stringify(pulls)).toEqual({
        ok: false,
        reason,
      });
  });
});

describe("pin pull", () => {
  it("goes straight down when both ways are open, and tells each fall", () => {
    const b = boardOf(MEDIUM);
    let s = b.start;
    const steps = [3, 2, 1].map((pin) => {
      const next = pull(b, s, pin);
      if (!next) throw new Error(`pin ${pin} is refused`);
      s = next.state;
      return next.steps;
    });
    const calm = { putOut: 0, taken: 0, burnt: false };
    expect(steps).toEqual([
      [{ ...calm, pin: 3, from: 2, to: 4, col: 2, moved: "f", putOut: 1 }],
      [],
      [
        { ...calm, pin: 1, from: 1, to: 2, col: 1, moved: "g" },
        { ...calm, pin: 2, from: 2, to: 3, col: 1, moved: "g" },
      ],
    ]);
    expect(s.rooms).toEqual(["a", "", "", "fg", ""]);
    // The state before a pull is left as it was.
    expect(b.start.rooms).toEqual(["a", "g", "f", "f", "w"]);
  });

  it("plays on after a gem fell beside the basket, but nothing wins", () => {
    const beside = { ...EASY, basket: 0 };
    const s = [0, 3, 1].reduce((from, pin) => {
      const next = pull(boardOf(beside), from, pin);
      if (!next) throw new Error(`pin ${pin} is refused`);
      return next.state;
    }, boardOf(beside).start);
    expect(s).toMatchObject({ out: "play", gems: 1 });
    expect(study(beside).get(keyOf(s))?.win).toBe(false);
  });
});

describe("pin levels", () => {
  it.each<[string, Partial<Record<keyof PinData, unknown>>]>([
    ["bad-things", { things: [".w.", ".ga"] }],
    ["bad-things", { things: [".w.", ".gx", ".f."] }],
    ["bad-pins", { pins: [".d.", ".dl", ".d.", ".d."] }],
    ["bad-pins", { pins: [".d.", ".dl", ".u."] }],
    ["bad-basket", { basket: 3 }],
    ["thing-without-room", { things: ["ww.", ".ga", ".f."] }],
    ["not-one-acorn", { things: [".a.", ".ga", ".f."] }],
    ["bad-gems", { things: [".w.", ".fa", ".f."] }],
    [
      "too-many-things",
      { things: ["ggg", "fff", "f.a"], pins: ["ddd", "ddd", "ddd"] },
    ],
    [
      "too-much-water",
      { things: ["www", "wga", "..."], pins: ["ddd", "ddd", "ddd"] },
    ],
    [
      "too-many-pins",
      { things: ["w..", ".ga", ".f."], pins: ["RRd", "RRd", "RRd"] },
    ],
    ["pin-to-nowhere", { pins: [".l.", ".dl", ".d."] }],
    ["pin-to-nowhere", { pins: [".d.", ".dr", ".d."] }],
    ["crossing-ways", { pins: [".d.", ".Rl", ".dd"] }],
    ["useless-room", { pins: ["dd.", "ddl", "dd."] }],
  ])("refuses a level: %s", (problem, change) => {
    expect(levelProblem({ ...EASY, ...change })).toBe(problem);
  });

  it("knows the size of a level, and whether one fall ahead is enough", () => {
    const measured = [EASY, MEDIUM, HARD].map((d) => {
      const all = study(d);
      const start = all.get(keyOf(boardOf(d).start));
      return [all.size, start?.pulls, start?.luck.toFixed(4), direct(d)];
    });
    expect(measured).toEqual([
      [13, 4, "0.1667", true],
      [77, 4, "0.0208", false],
      [194, 7, "0.0030", false],
    ]);
  });

  it("finds no flaw in fair levels", () => {
    expect([EASY, MEDIUM, HARD, DEMO].map(flaw)).toEqual(Array(4).fill(null));
  });

  it("names a fire that changes nothing", () => {
    const idle = {
      ...EASY,
      things: [".w.", ".ga", ".ff"],
      pins: [".d.", ".dl", ".dd"],
    };
    expect(flaw(idle)).toBe("the fire at 2,2 changes nothing");
  });
});
