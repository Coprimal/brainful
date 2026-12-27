import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FRAMES,
  MACHINES,
  rulesOf,
} from "../../src/client/types/gears/guide-data.ts";
import {
  type Board,
  cycle,
  fitsOf,
  hint,
  isHintFree,
  isWon,
  newBoard,
  nextStep,
  place,
  putBack,
  runOf,
  sizesOf,
  stagesOf,
  undo,
  wheelsOf,
} from "../../src/client/types/gears/logic.ts";
import {
  mesh,
  placesOf,
  ratesOf,
} from "../../src/client/types/gears/places.ts";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/gears.ts";
import { type GearsData, isTouching } from "../../src/core/types/gears-sim.ts";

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
/** The first bell drives the second one. */
const ROW: GearsData = {
  height: 12,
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
const WINS: [string, GearsData, number[]][] = [
  ["easy", EASY, [0, 2, 3, 2, 0]],
  ["medium", MEDIUM, [0, 3, 0, 3, 0, 3, 2]],
  ["hard", HARD, [2, 2, 2, 2, 0, 3, 2, 0, 0, 0]],
  ["row", ROW, [2, 2]],
];

/** A placement that has to work. */
function put(b: Board, gear: number, peg: number): Board {
  const next = place(b, gear, peg);
  if (typeof next === "string") throw new Error(next);
  return next;
}
const accepts = (b: Board) =>
  verify({ data: b.data } as unknown as Level, { on: sizesOf(b) });

describe("gears: moves", () => {
  it("lifts a gear before it is placed, and says why it can't be", () => {
    const b = put(newBoard({ ...EASY, height: 25 }), 0, 1);
    expect(place(b, 1, 1)).toBe("taken");
    expect(place(b, 1, 4)).toBe("wall");
    expect(place(b, 2, 3)).toBe("gear");
    // Where a gear lay is no reason against its new peg.
    expect(sizesOf(put(b, 0, 3))).toEqual([0, 0, 0, 2, 0]);
    expect(fitsOf(b, 0)).toEqual([0, 2, 3]);
    expect(place(b, 0, 1)).toBe(b);
    expect(putBack(b, 1)).toBe(b);
  });

  it("undoes placement by placement", () => {
    const one = put(newBoard(EASY), 0, 1);
    const two = put(one, 0, 3);
    const none = putBack(two, 0);
    expect(sizesOf(none)).toEqual([0, 0, 0, 0, 0]);
    expect(undo(none).on).toEqual(two.on);
    expect(undo(undo(none)).on).toEqual(one.on);
    expect(undo(undo(undo(none))).past).toEqual([]);
  });

  it("makes one step of the keys' changes on one peg", () => {
    const first = put(newBoard(EASY), 0, 0);
    const two = cycle(first, 3);
    const three = cycle(two, 3);
    expect([two, three].map((b) => sizesOf(b)[3])).toEqual([2, 3]);
    expect(undo(three).on).toEqual(first.on);
    // Once round: as if nothing had been done.
    const round = cycle(three, 3);
    expect([round.on, round.past]).toEqual([first.on, first.past]);
    // Another peg between is another step.
    const back = cycle(cycle(two, 2), 3);
    expect(back.past).toHaveLength(first.past.length + 3);
  });
});

describe("gears: hints", () => {
  it.each(WINS)("lead from a wrong board to a win: %s", (_, data, on) => {
    const wrong = on.findIndex((r) => !r);
    let b = newBoard(data);
    if (wrong >= 0) b = put(b, 0, fitsOf(b, 0).filter((i) => !on[i])[0]);
    const [bad] = b.on.filter((gear) => gear !== null);
    if (bad !== undefined)
      expect(nextStep(b)).toEqual({ gear: bad, peg: null });
    for (let next = hint(b); next; next = hint(b)) {
      b = next.board;
      const { peg } = next.step;
      // Each new gear turns at once.
      const at = wheelsOf(b).indexOf(
        1 + data.bells.length + data.still.length + next.step.gear,
      );
      if (peg !== null) expect(runOf(b).ways[at]).not.toBe(0);
    }
    expect(isWon(b)).toBe(true);
    expect(sizesOf(b)).toEqual(on);
    expect(accepts(b)).toEqual({ ok: true });
    expect(isHintFree(b)).toBe(true);
  });

  it("are free where they were shown, after an undo as well", () => {
    const b = newBoard(EASY);
    expect(isHintFree(b)).toBe(false);
    const after = hint(b)?.board as Board;
    expect(isHintFree(after)).toBe(false);
    expect(isHintFree(undo(after))).toBe(true);
  });
});

describe("gears: a submission", () => {
  it("is built up gear by gear, and only if it wins", () => {
    const stages = stagesOf(HARD, { on: WINS[2][2] });
    expect(stages).toHaveLength(7);
    for (const b of stages) expect(runOf(b).ways.slice(4)).not.toContain(0);
    expect(accepts(stages[6])).toEqual({ ok: true });
    for (const bad of [null, { on: [2, 2] }, { on: [0, 0, 0, 0, 0] }])
      expect(stagesOf(EASY, bad)).toEqual([newBoard(EASY)]);
  });
});

/** Off by this part of a tooth from a tooth in the middle of a gap. */
function offBy(b: Board, angles: readonly number[], isAll = false): number[] {
  const { gears, ways } = runOf(b);
  return gears.flatMap((g, i) =>
    gears.slice(0, i).flatMap((o, j) => {
      if (!isTouching(g, o) || !(isAll || (ways[i] && ways[j]))) return [];
      const way = Math.atan2(g[1] - o[1], g[0] - o[0]);
      const teeth =
        ((way - angles[j]) * 4 * o[2] +
          (way + Math.PI - angles[i]) * 4 * g[2]) /
          (2 * Math.PI) -
        0.5;
      return Math.abs(teeth - Math.round(teeth));
    }),
  );
}
/** Angles that mesh nowhere. */
const lots = (n: number) => [...Array(n).keys()].map((i) => (i * 1.7) % 6);

describe("gears: teeth", () => {
  it.each(WINS)("stand in gaps wherever gears drive: %s", (_, data, on) => {
    const b = stagesOf(data, { on }).at(-1) as Board;
    const r = runOf(b);
    const before = lots(r.gears.length);
    const angles = mesh(r, before);
    const rates = ratesOf(r);
    expect(rates[0]).toBe(data.motor[3]);
    expect(rates.map(Math.sign)).toEqual(r.ways);
    for (const turn of [0, 0.4, 25]) {
      const now = angles.map((a, i) => a + turn * rates[i]);
      const off = offBy(b, now);
      expect(off.length).toBeGreaterThanOrEqual(
        r.gears.length - 1 - data.still.length,
      );
      for (const part of off) expect(part).toBeLessThan(0.02);
      // What meshes stays where it is.
      for (const [i, a] of mesh(r, now).entries())
        expect(a).toBeCloseTo(now[i], 6);
    }
    // To the nearest angle: at most half a tooth.
    expect(angles[0]).toBe(before[0]);
    for (const [i, a] of angles.entries())
      expect(Math.abs(a - before[i])).toBeLessThanOrEqual(
        Math.PI / (4 * r.gears[i][2]) + 1e-9,
      );
  });

  it("mesh without a drive too, and nothing turns in a jam", () => {
    // Beside the bell, far from the motor.
    const b = put(newBoard(EASY), 0, 4);
    const angles = mesh(runOf(b), lots(3));
    expect(angles.slice(0, 2)).toEqual(lots(3).slice(0, 2));
    expect(offBy(b, angles, true)[0]).toBeCloseTo(0);

    const jam: GearsData = {
      motor: [5, 5, 3, 1],
      bells: [[16, 5, 2, 1]],
      still: [],
      pegs: [
        [11, 5],
        [8, 9],
      ],
      tray: [2, 3],
    };
    const r = runOf(put(put(newBoard(jam), 1, 0), 0, 1));
    expect(r.jams).toHaveLength(1);
    expect(ratesOf(r)).toEqual([0, 0, 0, 0]);
  });
});

describe("gears: places", () => {
  it("keeps the tray under the field, its gears apart and inside", () => {
    for (const d of [EASY, MEDIUM, HARD, { ...EASY, tray: Array(6).fill(4) }]) {
      const { floor, height, tray, small } = placesOf(d);
      expect([floor, height]).toEqual(
        d.height === 21 ? [252, 344] : [324, 416],
      );
      let end = 0;
      for (const [i, [x, y]] of tray.entries()) {
        const half = d.tray[i] * 12 * small;
        expect(x - half).toBeGreaterThan(end + 12);
        expect([y - half > floor, y + half < height]).toEqual([true, true]);
        end = x + half;
      }
      expect(end).toBeLessThan(360 - 12);
    }
  });
});

describe("gears: guide", () => {
  it("first turns the bell the wrong way, and then wins", () => {
    const boards = [...new Set(FRAMES.map((f) => f.board))];
    expect(boards.map(sizesOf)).toEqual([
      [0, 0, 0],
      [3, 0, 0],
      [0, 0, 3],
      [0, 2, 3],
    ]);
    const [, wrong] = boards;
    expect(runOf(wrong).ways[1]).toBe(-DEMO.bells[0][3]);
    expect(boards.map(isWon)).toEqual([false, false, false, true]);
  });

  it("has short texts, and rules only for what the level has", () => {
    for (const { text } of rulesOf()) expect(checkText(text)).toEqual([]);
    const kinds = (d?: GearsData) => rulesOf(d).map((r) => r.of);
    expect(kinds()).toEqual(["goal", "touch", "still", "jam"]);
    expect(kinds(EASY)).toEqual(["goal", "touch"]);
    expect(kinds(MEDIUM)).toEqual(kinds());
    expect(kinds(HARD)).toEqual(["goal", "touch", "still"]);
  });

  it("has pictures that do what the rules say", () => {
    const { goal, touch, jam } = MACHINES;
    expect(isWon(goal)).toBe(true);
    expect(runOf(touch).ways).toEqual([1, -1, 1]);
    expect(runOf(jam).jams).toEqual([[1, 2]]);
  });
});
