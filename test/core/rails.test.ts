import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom } from "../../src/core/room.ts";
import {
  direct,
  idle,
  type RailsData,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/rails.ts";
import {
  blocksOf,
  gameOf,
  inWay,
  parseYard,
  type Yard,
} from "../../src/core/types/rails-sim.ts";

// Rooms written here only, never a real level's.

/** Climb the block, ride it to the back, step up to the flag. */
const RIDE: RailsData = {
  ground: ["2000", "0000", "0000", "0000"],
  items: ["F...", "....", "....", "...S"],
  rails: [{ x: 1, y: 2, z: 0, dir: "U", len: 2 }],
};

/** The same up a wall. */
const LIFT: RailsData = {
  ground: ["003"],
  items: ["S.F"],
  rails: [{ x: 1, y: 0, z: 0, dir: "^", len: 2 }],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });
const end = (data: unknown, moves: string) => {
  const yard = parseYard(data) as Yard;
  const { states, isLegal } = replayRoom(gameOf(yard), moves);
  const state = states[states.length - 1] ?? gameOf(yard).start;
  return { at: state.at, blocks: blocksOf(yard, state.gone), isLegal };
};
/** What is in the way of block `n` after `moves`. */
const stop = (data: unknown, moves: string, n: number) => {
  const yard = parseYard(data) as Yard;
  const { states } = replayRoom(gameOf(yard), moves);
  return inWay(yard, states[states.length - 1] ?? gameOf(yard).start, n);
};

describe("rails", () => {
  it("accepts its own solution, which needs the block", () => {
    for (const [data, moves] of [
      [RIDE, "ULL1L"],
      [LIFT, "R1R"],
    ] as const) {
      expect(schema.safeParse(data).success).toBe(true);
      expect(solution(data)).toEqual({ moves });
      expect(play(data, moves)).toEqual({ ok: true });
      expect([direct(data), idle(data)]).toEqual([true, false]);
      expect(["home", "turned"]).toContain(seen(data));
    }
    expect(play(RIDE, "ULL1").reason).toBe("not-solved");
  });

  it("carries who stands on it, sideways and up, and a second tap back", () => {
    expect(end(RIDE, "ULL1")).toMatchObject({
      at: 1,
      blocks: [{ cell: 1, z: 0 }],
    });
    expect(end(RIDE, "ULL11")).toEqual(end(RIDE, "ULL"));
    expect(end(RIDE, "1")).toMatchObject({
      at: 15,
      blocks: [{ cell: 1, z: 0 }],
    });
    expect(end(LIFT, "R1")).toMatchObject({ at: 1, blocks: [{ z: 2 }] });
    expect(end(LIFT, "R11")).toEqual(end(LIFT, "R"));
  });

  it("does not start with the walker in its way, at any height", () => {
    // On the floor of its last cell, and of the one half way.
    for (const moves of ["UUULL", "UULL"]) {
      expect(end(RIDE, moves).isLegal).toBe(true);
      expect(play(RIDE, `${moves}1`).reason).toBe("illegal-move");
      expect(stop(RIDE, moves, 0)).toEqual({ blocks: [], isWalker: true });
    }
    // It would pass over the head.
    const over = {
      ground: ["0000"],
      items: ["FS.."],
      rails: [{ x: 3, y: 0, z: 2, dir: "L", len: 1 }],
    };
    expect(play(over, "R1").reason).toBe("illegal-move");
    expect(end(over, "1").isLegal).toBe(true);
  });

  it("does not start with a block in its way, only at its own height", () => {
    const other = (z: number) => ({
      ...RIDE,
      rails: [...RIDE.rails, { x: 1, y: 1, z, dir: "R", len: 1 }],
    });
    expect(stop(other(0), "", 0)).toEqual({ blocks: [1], isWalker: false });
    expect(play(other(0), "1").reason).toBe("illegal-move");
    expect(end(other(0), "21").isLegal).toBe(true);
    // Under a higher one it goes through, but not with somebody on it.
    expect(end(other(2), "1").isLegal).toBe(true);
    expect(play(other(2), "ULL1").reason).toBe("illegal-move");
    expect(end(other(2), "2ULL1").isLegal).toBe(true);
  });

  it("is climbed one step at a time, and left at any height", () => {
    // Up already, the block is a wall for who stands on the floor.
    expect(play(LIFT, "1R").reason).toBe("illegal-move");
    expect(end(LIFT, "R1L")).toMatchObject({ at: 0, isLegal: true });
    expect(play(LIFT, "R2").reason).toBe("illegal-move");
  });

  it("wants every gem", () => {
    const more = { ...RIDE, items: ["F..G", "....", "....", "...S"] };
    expect(play(more, "ULL1L").reason).toBe("not-solved");
    expect(play(more, "UUUL1LL")).toEqual({ ok: true });
  });

  it("calls a level direct only with a single tap", () => {
    // One lift, a wall, and another lift.
    const two = {
      ground: ["00303"],
      items: ["S...F"],
      rails: [
        { x: 1, y: 0, z: 0, dir: "^", len: 2 },
        { x: 3, y: 0, z: 0, dir: "^", len: 2 },
      ],
    };
    expect(solution(two)?.moves).toHaveLength(6);
    expect(direct(two)).toBe(false);
  });

  it("refuses a rail that does not fit", () => {
    const bad = (rail: object, change: object = {}) =>
      schema.safeParse({
        ...RIDE,
        ...change,
        rails: [{ ...RIDE.rails[0], ...rail }],
      }).success;
    expect(bad({})).toBe(true);
    expect(bad({ y: 1 })).toBe(false);
    expect(bad({ len: 4 })).toBe(false);
    expect(bad({ dir: "^", z: 1 })).toBe(false);
    // Through a floor, over the flag, over a gem.
    expect(bad({}, { ground: ["2000", "0100", "0000", "0000"] })).toBe(false);
    expect(bad({ dir: "L", x: 1, y: 0, z: 2, len: 1 })).toBe(false);
    expect(bad({}, { items: ["F...", ".G..", "....", "...S"] })).toBe(false);
    // On the walker, or on another block.
    expect(bad({ x: 3, y: 3 })).toBe(false);
    const [rail] = RIDE.rails;
    const twice = { ...RIDE, rails: [rail, { ...rail, z: 1 }] };
    expect(schema.safeParse(twice).success).toBe(false);
    expect(schema.safeParse({ ...RIDE, rails: [] }).success).toBe(false);
  });
});
