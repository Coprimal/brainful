import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom } from "../../src/core/room.ts";
import {
  direct,
  idle,
  schema,
  seen,
  solution,
  verify,
  type WheelData,
} from "../../src/core/types/wheel.ts";
import {
  gameOf,
  type Hall,
  heightsOf,
  parseHall,
} from "../../src/core/types/wheel-sim.ts";

// Rooms written here only, never a real level's.

/** Onto the arm, one turn across, off it and down to the flag. */
const RIDE: WheelData = {
  ground: ["1113", "...1", "...1", "...1"],
  items: ["..S.", "....", "....", "...F"],
  wheels: [{ x: 1, y: 2, middle: 0, arms: "1--1" }],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });
const end = (data: unknown, moves: string) => {
  const { states, isLegal } = replayRoom(
    gameOf(parseHall(data) as Hall),
    moves,
  );
  return { ...states[states.length - 1], isLegal };
};

describe("wheel", () => {
  it("accepts its own solution, which needs the turntable", () => {
    expect(schema.safeParse(RIDE).success).toBe(true);
    expect(solution(RIDE)).toEqual({ moves: "LD1RD" });
    expect(play(RIDE, "LD1RD")).toEqual({ ok: true });
    expect([direct(RIDE), idle(RIDE)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(RIDE));
  });

  it("carries who stands on an arm, and not who stands on the middle", () => {
    expect(end(RIDE, "LD")).toMatchObject({ at: 5, turns: [0] });
    expect(end(RIDE, "LD1")).toMatchObject({ at: 10, turns: [1] });
    expect(end(RIDE, "LDD1")).toMatchObject({ at: 9, turns: [1] });
    expect(end(RIDE, "L1")).toMatchObject({ at: 1, turns: [1] });
  });

  it("is as at the start after four turns", () => {
    const hall = parseHall(RIDE) as Hall;
    const game = gameOf(hall);
    const { states } = replayRoom(game, "LD1111");
    const [on, back] = [states[2], states[6]];
    expect(back?.turns).toEqual([4]);
    expect(on && back && game.key(back) === game.key(on)).toBe(true);
    expect(heightsOf(hall, [4])).toEqual(heightsOf(hall, [0]));
    expect(heightsOf(hall, [1])).not.toEqual(heightsOf(hall, [0]));
  });

  it("refuses a step into the well and onto what is two steps higher", () => {
    // After two turns no arm is to the north.
    expect(play(RIDE, "L1D").reason).toBe("not-solved");
    expect(play(RIDE, "L11D").reason).toBe("illegal-move");
    const high = {
      ...RIDE,
      ground: ["0003", "...1", "...1", "...1"],
      wheels: [{ x: 1, y: 2, middle: 0, arms: "2--1" }],
    };
    expect(play(high, "LD").reason).toBe("illegal-move");
    expect(end(high, "L1D").isLegal).toBe(true);
    expect(play(RIDE, "LD2").reason).toBe("illegal-move");
  });

  it("wants every gem", () => {
    const more = { ...RIDE, items: ["G.S.", "....", "....", "...F"] };
    expect(play(more, "LD1RD").reason).toBe("not-solved");
    expect(play(more, "LLRD1RD")).toEqual({ ok: true });
  });

  it("calls a level direct only with its turns at one point", () => {
    const two = {
      ground: ["111", "...", "...", "...", "111"],
      items: ["S..", "...", "...", "...", "..F"],
      wheels: [{ x: 1, y: 2, middle: 1, arms: "1---" }],
    };
    // Two turns in a row are one time.
    expect(solution(two)?.moves).toBe("RD11DR");
    expect(direct(two)).toBe(true);
    const twice = {
      ...two,
      wheels: [{ x: 1, y: 2, middle: 1, arms: "-1--" }],
    };
    // Three to fetch the arm, two to cross on it.
    expect(solution(twice)?.moves).toBe("R111D11DR");
    expect(direct(twice)).toBe(false);
  });

  it("refuses a turntable that does not fit", () => {
    const bad = (change: object) =>
      schema.safeParse({ ...RIDE, ...change }).success;
    const [wheel] = RIDE.wheels;
    expect(bad({ wheels: [{ ...wheel, x: 0 }] })).toBe(false);
    expect(bad({ wheels: [{ ...wheel, x: 2 }] })).toBe(false);
    expect(bad({ wheels: [wheel, wheel] })).toBe(false);
    expect(bad({ wheels: [{ ...wheel, arms: "----" }] })).toBe(false);
    expect(bad({ wheels: [] })).toBe(false);
    expect(bad({ items: ["..S.", "....", ".G..", "...F"] })).toBe(false);
    expect(bad({ ground: ["1.13", "...1", "...1", "...1"] })).toBe(false);
  });
});
