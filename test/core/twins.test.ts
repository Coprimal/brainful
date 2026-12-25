import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom } from "../../src/core/room.ts";
import {
  direct,
  idle,
  schema,
  seen,
  solution,
  type TwinsData,
  verify,
} from "../../src/core/types/twins.ts";
import {
  type Dir,
  gameOf,
  parseStage,
  press,
  type Stage,
  taken,
} from "../../src/core/types/twins-sim.ts";

// Rooms written here only, never a real level's.

/** The front one stops at the wall, the other climbs it and goes on up. */
const WALL: TwinsData = {
  ground: ["2233", "0033", "0000", "0000"],
  items: ["F...", "FS..", ".S..", "...."],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** Every walker after `moves`, in a row of heights: its cell and its feet. */
const walk = (ground: string, starts: readonly number[], moves: string) => {
  const room = { w: ground.length, h: 1, ground: [...ground].map(Number) };
  let walkers = starts.map((cell) => ({ cell, z: room.ground[cell] ?? 0 }));
  let last = { went: [] as boolean[], isClimb: false };
  for (const dir of moves) {
    const p = press(room, walkers, dir as Dir);
    walkers = p.walkers;
    last = p;
  }
  return {
    at: walkers.map((o) => [o.cell, o.z]),
    went: last.went,
    isClimb: last.isClimb,
  };
};

describe("twins", () => {
  it("accepts its own solution, which needs the head", () => {
    expect(schema.safeParse(WALL).success).toBe(true);
    expect(solution(WALL)).toEqual({ moves: "UUL" });
    expect(play(WALL, "UUL")).toEqual({ ok: true });
    expect([direct(WALL), idle(WALL)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(WALL));
    expect(play(WALL, "UU").reason).toBe("not-solved");
  });

  it("keeps two in a row apart, and closes up where the front one stops", () => {
    expect(walk("0000", [0, 1], "R").at).toEqual([
      [1, 0],
      [2, 0],
    ]);
    const stop = walk("00003", [0, 2], "RR");
    expect(stop.at).toEqual([
      [2, 0],
      [3, 0],
    ]);
    expect(stop.went).toEqual([true, false]);
  });

  it("steps onto a head, and from there one step higher", () => {
    const up = walk("0002", [1, 2], "R");
    expect(up).toMatchObject({ isClimb: true, went: [true, false] });
    expect(up.at).toEqual([
      [2, 1],
      [2, 0],
    ]);
    expect(walk("0002", [1, 2], "RR").at).toEqual([
      [3, 2],
      [2, 0],
    ]);
    // Alone it is too high.
    expect(walk("0002", [2], "R").went).toEqual([false]);
  });

  it("carries the upper one along, up a step too, which is no climb", () => {
    // 1 stands at the wall of the left edge, 0 climbs it.
    const back = walk("0010", [0, 1], "L");
    expect(back.at).toEqual([
      [0, 0],
      [0, 1],
    ]);
    const on = walk("0010", [0, 1], "LRR");
    expect(on).toMatchObject({ isClimb: false, went: [true, true] });
    expect(on.at).toEqual([
      [2, 1],
      [2, 2],
    ]);
  });

  it("goes down from any height, onto a head too", () => {
    expect(walk("30", [0], "R").at).toEqual([[1, 0]]);
    expect(walk("30", [0, 1], "R")).toMatchObject({
      at: [
        [1, 1],
        [1, 0],
      ],
      isClimb: true,
    });
  });

  it("builds a tower of three, and takes it apart at a wall", () => {
    expect(walk("0103", [0, 1, 2], "RR").at).toEqual([
      [2, 2],
      [2, 1],
      [2, 0],
    ]);
    expect(walk("0103", [0, 1, 2], "RRR").at).toEqual([
      [3, 3],
      [2, 1],
      [2, 0],
    ]);
    // Two heads are too high from the floor.
    expect(walk("0003", [0, 1, 2], "RR").at[0]).toEqual([1, 0]);
  });

  it("does not count a head over a flag", () => {
    const stage = parseStage(WALL) as Stage;
    const game = gameOf(stage);
    const { states } = replayRoom(game, "U");
    const both = { walkers: [4, 4].map((cell, z) => ({ cell, z })) };
    expect(states).toHaveLength(2);
    expect(taken(stage, both)).toEqual([4]);
    expect(game.isWon(both)).toBe(false);
  });

  it("takes any walker for any flag", () => {
    const game = gameOf(parseStage(WALL) as Stage);
    const [a, b] = [
      { cell: 0, z: 2 },
      { cell: 4, z: 0 },
    ];
    for (const walkers of [
      [a, b],
      [b, a],
    ])
      expect(game.isWon({ walkers })).toBe(true);
    expect(game.key({ walkers: [a, b] })).toBe(game.key({ walkers: [b, a] }));
  });

  it("refuses a press that moves nobody", () => {
    const shut = { ground: ["00", "33"], items: ["SS", "FF"] };
    expect(play(shut, "D").reason).toBe("illegal-move");
    expect(solution(shut)).toBeNull();
  });

  it("wants as many flags as walkers, two or three of each", () => {
    const has = (...items: string[]) =>
      schema.safeParse({ ground: items.map(() => "0000"), items }).success;
    expect(has("SSFF")).toBe(true);
    expect(has("SSFF", "S..F")).toBe(true);
    expect(has("SFFF", "S...")).toBe(false);
    expect(has("SF..")).toBe(false);
    expect(has("SSSS", "FFFF")).toBe(false);
    expect(has("SSFF", "G...")).toBe(false);
  });
});
