import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  flaw,
  solution,
  unique,
  verify,
} from "../../src/core/types/gears.ts";
import {
  type GearsData,
  levelProblem,
  run,
} from "../../src/core/types/gears-sim.ts";
import { canJam, joins, study } from "../../src/core/types/gears-solve.ts";

const EASY: GearsData = {
  motor: [21, 6, 3, -1],
  bells: [[19, 19, 3, -1]],
  still: [],
  pegs: [
    [17, 9],
    [25, 9],
    [20, 13],
    [25, 13],
    [19, 24],
  ],
  tray: [2, 2, 3],
};
const MEDIUM: GearsData = {
  motor: [5, 21, 3, -1],
  bells: [[18, 9, 3, 1]],
  still: [[24, 15, 3]],
  pegs: [
    [7, 9],
    [12, 9],
    [6, 15],
    [12, 15],
    [18, 15],
    [13, 21],
    [9, 24],
  ],
  tray: [2, 3, 3, 3],
};
const HARD: GearsData = {
  height: 21,
  motor: [5, 11, 2, 1],
  bells: [
    [21, 11, 2, -1],
    [13, 8, 3, 1],
  ],
  still: [[9, 16, 3]],
  pegs: [
    [9, 3],
    [13, 3],
    [17, 3],
    [21, 3],
    [25, 3],
    [5, 6],
    [21, 7],
    [9, 11],
    [17, 11],
    [25, 11],
  ],
  tray: [2, 2, 2, 2, 2, 3],
};
const tried = (data: GearsData, on: unknown) =>
  verify({ data } as unknown as Level, { on });

describe("gears verify", () => {
  it.each([
    ["easy", EASY, [0, 2, 3, 2, 0]],
    ["medium", MEDIUM, [0, 3, 0, 3, 0, 3, 2]],
    ["hard", HARD, [2, 2, 2, 2, 0, 3, 2, 0, 0, 0]],
  ])("accepts the solution of the %s board", (_, data, on) => {
    expect(tried(data, on)).toEqual({ ok: true });
    expect(solution(data)).toEqual({ on });
  });

  it("refuses what does not fit, and gears the tray does not have", () => {
    for (const [data, on, reason] of [
      [EASY, [0, 2, 3, 2], "wrong-length"],
      [EASY, [0, 2, 3, 2, 2], "not-in-tray"],
      [EASY, [0, 4, 0, 0, 0], "not-in-tray"],
      [EASY, [0, 3, 0, 2, 0], "gear"],
      // The last peg is too low only on the lower field.
      [EASY, [0, 2, 3, 0, 2], "not-solved"],
      [{ ...EASY, height: 25 }, [0, 2, 3, 0, 2], "wall"],
      [EASY, [0, 2.5, 3, 2, 0], "invalid-submission"],
      [EASY, null, "invalid-submission"],
    ] as const)
      expect(tried(data, on), JSON.stringify(on)).toEqual({
        ok: false,
        reason,
      });
  });

  it("refuses a bell that turns against its arrow", () => {
    const on = [2, 0, 3, 2, 0];
    expect(run(EASY, on)).toMatchObject({ ways: [-1, 1, 1, -1, 1], jams: [] });
    expect(tried(EASY, on)).toEqual({ ok: false, reason: "not-solved" });
  });

  it("refuses a sleeping gear that turns", () => {
    const on = [0, 0, 0, 3, 3, 3, 2];
    const { ways, jams } = run(MEDIUM, on);
    // The bell turns as its arrow says, only the sleeping gear is wrong.
    expect(ways.slice(0, 3)).toEqual([-1, 1, 1]);
    expect(jams).toEqual([]);
    expect(tried(MEDIUM, on)).toEqual({ ok: false, reason: "not-solved" });
  });
});

describe("gears run", () => {
  it("jams on a ring of three, even with the bell turning as it should", () => {
    const ring: GearsData = {
      motor: [5, 5, 3, 1],
      bells: [[16, 5, 2, 1]],
      still: [],
      pegs: [
        [11, 5],
        [8, 9],
      ],
      tray: [2, 3],
    };
    expect(tried(ring, [3, 0])).toEqual({ ok: true });
    expect(run(ring, [3, 2])).toMatchObject({
      ways: [1, 1, -1, -1],
      jams: [[2, 3]],
      isWon: false,
    });
  });

  it("lets a bell drive another gear on", () => {
    const row: GearsData = {
      motor: [4, 5, 2, 1],
      bells: [
        [12, 5, 2, 1],
        [20, 5, 2, 1],
      ],
      still: [],
      pegs: [
        [8, 5],
        [16, 5],
      ],
      tray: [2, 2],
    };
    // Motor, both bells, both pegs.
    expect(run(row, [2, 2])).toMatchObject({
      ways: [1, 1, 1, -1, -1],
      from: [-1, 3, 4, 0, 1],
      isWon: true,
    });
  });
});

describe("gears levels", () => {
  it.each<[string, Partial<GearsData>]>([
    ["bad-height", { height: 28 }],
    ["bad-height", { height: 11 }],
    ["bad-bells", { bells: [] }],
    ["too-many-sleeping", { still: Array(3).fill([5, 5, 2]) }],
    ["bad-pegs", { pegs: [] }],
    ["bad-tray", { tray: [] }],
    ["bad-radius", { tray: [2, 5] }],
    ["bad-radius", { still: [[5, 5, 1]] }],
    ["outside", { height: 22 }],
    ["fixed-gears-touch", { still: [[21, 11, 2]] }],
    [
      "pegs-too-close",
      {
        pegs: [
          [5, 5],
          [7, 6],
        ],
      },
    ],
    ["peg-under-gear", { pegs: [[20, 5]] }],
  ])("refuses a level: %s", (problem, change) => {
    expect(levelProblem({ ...EASY, ...change })).toBe(problem);
  });

  it("knows the size of a level, and which one is easy", () => {
    const measured = [EASY, MEDIUM, HARD].map((d) => {
      const all = study(d);
      return [all?.size, all && joins(all).length, canJam(d), direct(d)];
    });
    expect(measured).toEqual([
      [34, 2, false, true],
      [214, 4, true, false],
      [1020, 4, false, false],
    ]);
  });

  it("finds one solution and no flaw in fair levels", () => {
    for (const d of [EASY, MEDIUM, HARD])
      expect([unique(d), flaw(d)]).toEqual(["unique", null]);
  });

  it("asks for clear room only between gears the tray can put there", () => {
    // Two gears of size 3 would nearly touch on pegs 6.4 apart.
    const pegs: GearsData["pegs"] = [...EASY.pegs, [5, 5], [10, 9]];
    expect(flaw({ ...EASY, pegs })).toBeNull();
    expect(flaw({ ...EASY, pegs, tray: [2, 2, 3, 3] })).toBe(
      "the gear of size 3 at 5,5 and the gear of size 3 at 10,9 nearly touch or barely overlap",
    );
  });

  it("counts a win with a gear too many as another solution", () => {
    expect(unique({ ...EASY, tray: [2, 2, 2, 3] })).toBe("multiple");
  });

  it.each<[string, Partial<GearsData>]>([
    ["the sleeping gear at 5,20 changes nothing", { still: [[5, 20, 2]] }],
    [
      "no gear of the tray fits on the peg at 40,5",
      { pegs: [...EASY.pegs, [40, 5]] },
    ],
    [
      "the gear of size 3 at 19,19 and the gear of size 2 at 14,17 nearly touch or barely overlap",
      { pegs: [...EASY.pegs, [14, 17]] },
    ],
    [
      "the solution leaves a gear of size 3 in the tray",
      { tray: [2, 2, 3, 3] },
    ],
    ["the arrows of the bells change nothing", { pegs: EASY.pegs.slice(1, 4) }],
  ])("names a flaw: %s", (sentence, change) => {
    expect(flaw({ ...EASY, ...change })).toBe(sentence);
  });
});
