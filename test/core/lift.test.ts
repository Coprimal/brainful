import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom, search } from "../../src/core/room.ts";
import {
  direct,
  idle,
  type LiftData,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/lift.ts";
import {
  gameOf,
  type Hall,
  hallOf,
  heightIn,
  parseHall,
} from "../../src/core/types/lift-sim.ts";

// Rooms written here only, never a real level's.

/** The crate goes onto the plate, and the lift is the step to the flag. */
const RISE: LiftData = {
  ground: ["3200", "2000", "0000", "0000"],
  items: ["...p", "FP..", ".S.B", "...."],
  up: 1,
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** A row of heights with what is on it; the walker starts at the S. */
const row = (ground: string, items: string, up = 1): Hall =>
  hallOf(
    {
      w: ground.length,
      h: 1,
      ground: [...ground].map(Number),
      items: [...items],
      start: items.indexOf("S"),
      flag: items.indexOf("F"),
    },
    up,
  );

/** Where the walker is and how high, then the crates; null when refused. */
const placed = (hall: Hall, moves: string) => {
  const { states, isLegal } = replayRoom(gameOf(hall), moves);
  const last = states.at(-1);
  if (!isLegal || !last) return null;
  return [
    [last.at, heightIn(hall, last, last.at)],
    ...last.crates.map(({ cell, z }) => [cell, z]),
  ];
};

describe("lift", () => {
  it("accepts its own solution, which needs the lift", () => {
    expect(schema.safeParse(RISE).success).toBe(true);
    expect(play(RISE, "DRRUULLL")).toEqual({ ok: true });
    const found = solution(RISE)?.moves ?? "";
    expect(found).toHaveLength(8);
    expect(play(RISE, found)).toEqual({ ok: true });
    expect([direct(RISE), idle(RISE)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(RISE));
    expect(play(RISE, "DRRUULL").reason).toBe("not-solved");
  });

  it("goes up with a crate on it, and sinks when the plate is free", () => {
    const hall = row("0000", "BPSp");
    hall.crates.push({ cell: 1, z: 0 });
    expect(placed(hall, "R")).toEqual([
      [3, 0],
      [0, 0],
      [1, 1],
    ]);
    expect(placed(hall, "RL")).toEqual([
      [2, 0],
      [0, 0],
      [1, 0],
    ]);
  });

  it("takes the player along who pushes a crate from the lift to the plate", () => {
    const hall = row("0000", "SPp.", 2);
    hall.crates.push({ cell: 1, z: 0 });
    expect(placed(hall, "R")).toEqual([
      [1, 2],
      [2, 0],
    ]);
    // On past the plate: the lift is down again in the same move.
    expect(placed(hall, "RR")).toEqual([
      [2, 1],
      [2, 0],
    ]);
  });

  it("is still up for the step from its plate, then sinks with the player", () => {
    // From the plate at 1 the lift is at 2; sunk it is at 0.
    const hall = row("0100", "SpPB", 2);
    expect(placed(hall, "RR")).toEqual([
      [2, 0],
      [3, 0],
    ]);
    // Three steps up, however, is too high even so.
    expect(placed(row("0010", "SpPB", 2), "RR")).toBeNull();
  });

  it("moves in the same step that pushes a crate off its plate", () => {
    const hall = row("00000", "SP.p.");
    hall.crates.push({ cell: 3, z: 0 });
    // The lift is up from the start; from it one steps down and pushes.
    expect(placed(hall, "RR")).toEqual([
      [2, 0],
      [3, 0],
    ]);
    expect(heightIn(hall, { at: 2, crates: hall.crates }, 1)).toBe(1);
    expect(placed(hall, "RRR")).toEqual([
      [3, 0],
      [4, 0],
    ]);
  });

  it("without the lifts it is walking and pushing alone", () => {
    const game = gameOf(parseHall(RISE) as Hall, false);
    expect(search(game, game.start, 10_000).kind).toBe("none");
  });

  it("refuses a color without its plate or its lift, and what goes too high", () => {
    const has = (over: Partial<LiftData>) =>
      schema.safeParse({ ...RISE, ...over }).success;
    expect(has({ items: ["...p", "FPq.", ".S.B", "...."] })).toBe(false);
    expect(has({ items: ["...p", "FPqQ", ".S.B", "...."] })).toBe(true);
    expect(has({ items: ["....", "FP..", ".S.B", "...."] })).toBe(false);
    expect(has({ items: ["...p", "FPPP", ".S.B", "P..."] })).toBe(false);
    expect(has({ items: ["...p", "FPPP", ".S.B", "q..Q"] })).toBe(false);
    expect(has({ ground: ["3200", "2300", "0000", "0000"] })).toBe(false);
    expect(has({ up: 3 })).toBe(false);
    expect(parseHall({ ground: "0", items: [] })).toBeNull();
    expect(play(RISE, "DR1").reason).toBe("invalid-submission");
  });
});
