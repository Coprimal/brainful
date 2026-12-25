import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom } from "../../src/core/room.ts";
import {
  direct,
  idle,
  type SinkData,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/sink.ts";
import {
  type Ground,
  gameOf,
  parseGround,
} from "../../src/core/types/sink-sim.ts";

// Rooms written here only, never a real level's.

/** Down over the soft cell to the gem, back up on what is a step by then. */
const STEP: SinkData = {
  ground: ["2230", "2200", "0000"],
  items: ["S...", ".F..", "G..."],
  soft: ["....", "#...", "...."],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** A row of heights with a soft cell each `#`; the walker starts at the S. */
const row = (ground: string, items: string, soft: string) =>
  parseGround({ ground: [ground], items: [items], soft: [soft] }) as Ground;
/** The heights after `moves`, or null when one is refused. */
const highOf = (room: Ground, moves: string) => {
  const { states, isLegal } = replayRoom(gameOf(room), moves);
  return isLegal ? (states.at(-1)?.high.join("") ?? null) : null;
};

describe("sink", () => {
  it("accepts its own solution, which needs the sinking", () => {
    expect(schema.safeParse(STEP).success).toBe(true);
    expect(solution(STEP)).toEqual({ moves: "DDUR" });
    expect(play(STEP, "DDUR")).toEqual({ ok: true });
    expect([direct(STEP), idle(STEP)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(STEP));
    expect(play(STEP, "DDU").reason).toBe("not-solved");
  });

  it("sinks when it is left, not when it is entered", () => {
    const room = row("11110", "S..GF", ".#...");
    expect(highOf(room, "R")).toBe("11110");
    expect(highOf(room, "RR")).toBe("10110");
    expect(highOf(room, "L")).toBeNull();
  });

  it("stops at the bottom, and firm ground never sinks", () => {
    const room = row("12000", "S..GF", ".#...");
    // On, off, back onto the floor it is now, off again.
    expect(highOf(room, "RR")).toBe("11000");
    expect(highOf(room, "RRLR")).toBe("10000");
    expect(highOf(room, "RRLRLR")).toBe("10000");
  });

  it("turns a wall of two steps into one", () => {
    const room = row("22000", "S..GF", ".#...");
    expect(highOf(room, "RR")).toBe("21000");
    expect(highOf(room, "RRL")).toBe("21000");
    // Not from the floor while it is still two steps high.
    const wall = row("02000", "S..GF", ".#...");
    expect(highOf(wall, "R")).toBeNull();
  });

  it("does not count the flag while a gem is left", () => {
    const data = {
      ground: ["000", "010"],
      items: ["SFG", "..."],
      soft: ["...", ".#."],
    };
    expect(play(data, "R").reason).toBe("not-solved");
    expect(play(data, "RRL")).toEqual({ ok: true });
  });

  it("refuses soft cells at the bottom, under a sign, none and too many", () => {
    const has = (over: Partial<SinkData>) =>
      schema.safeParse({ ...STEP, ...over }).success;
    expect(has({ soft: ["....", "#...", "..#."] })).toBe(false);
    expect(has({ soft: ["#...", "....", "...."] })).toBe(false);
    expect(has({ soft: ["....", ".#..", "...."] })).toBe(false);
    expect(has({ soft: ["....", "....", "...."] })).toBe(false);
    expect(has({ soft: ["....", "#..."] })).toBe(false);
    expect(has({ soft: ["....", "x...", "...."] })).toBe(false);
    expect(has({ items: ["S...", ".F..", "...."] })).toBe(false);
    const nine = (n: number) => ({
      ground: ["111111", "111111"],
      items: ["SFG...", "......"],
      soft: ["......", "######"].map((r, y) =>
        y ? r : `...${"#".repeat(n - 6)}`.padEnd(6, "."),
      ),
    });
    expect(schema.safeParse(nine(8)).success).toBe(true);
    expect(schema.safeParse(nine(9)).success).toBe(false);
  });
});
