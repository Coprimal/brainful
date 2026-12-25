import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom, search } from "../../src/core/room.ts";
import {
  type BubbleData,
  direct,
  idle,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/bubble.ts";
import {
  gameOf,
  type Loft,
  loftOf,
  parseLoft,
} from "../../src/core/types/bubble-sim.ts";

// Rooms written here only, never a real level's.

/** Onto the crate against the edge, up with it, over to the flag. */
const RISE: BubbleData = {
  ground: ["0302", "0100", "0000", "0000"],
  items: [".F..", "....", "SB..", "...."],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** A row of heights with its crates; the walker starts at the S. */
const row = (ground: string, items: string): Loft =>
  loftOf({
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...items],
    start: items.indexOf("S"),
    flag: items.indexOf("F"),
  });
/** Where all are after `moves`, or null when one is refused. */
const placed = (loft: Loft, moves: string) => {
  const { states, isLegal } = replayRoom(gameOf(loft), moves);
  const last = states.at(-1);
  if (!isLegal || !last) return null;
  return [last.at, ...last.crates.map(({ cell, z }) => [cell, z])];
};

describe("bubble", () => {
  it("accepts its own solution, which needs a bubble", () => {
    expect(schema.safeParse(RISE).success).toBe(true);
    expect(play(RISE, "RDRUUU1L")).toEqual({ ok: true });
    const found = solution(RISE)?.moves ?? "";
    expect(found).toHaveLength(8);
    expect(play(RISE, found)).toEqual({ ok: true });
    expect([direct(RISE), idle(RISE)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(RISE));
    expect(play(RISE, "RDRUUU1").reason).toBe("not-solved");
  });

  it("holds a crate over a pit until the bubble pops", () => {
    // Without a bubble it falls in; with one it crosses and keeps its height.
    expect(placed(row("11000", "SB..."), "R")).toEqual([1, [2, 0]]);
    expect(placed(row("210000", "SB...."), "1RR")).toBeNull();
    const loft = row("210000", "SB....");
    expect(placed(loft, "1")).toEqual([0, [1, 2]]);
    expect(placed(loft, "1R")).toEqual([1, [2, 2]]);
    expect(placed(loft, "1R1")).toEqual([1, [2, 0]]);
  });

  it("can't be entered while it hangs one step over the player", () => {
    expect(placed(row("0000", "SB.."), "1R")).toBeNull();
  });

  it("lifts the player who stands on the crate, and lets them down", () => {
    const loft = row("0003", "SB.F");
    expect(placed(row("003", "SBF"), "R1")).toEqual([1, [1, 1]]);
    expect(placed(row("003", "SBF"), "R1R")).toEqual([2, [1, 1]]);
    expect(placed(row("003", "SBF"), "R11")).toEqual([1, [1, 0]]);
    expect(placed(loft, "RR1")).toEqual([2, [2, 1]]);
  });

  it("has one bubble: a new one pops the last", () => {
    const loft = row("00000", "B.S.B");
    expect(placed(loft, "12")).toEqual([2, [0, 0], [4, 1]]);
    expect(placed(loft, "121")).toEqual([2, [0, 1], [4, 0]]);
  });

  it("gives none to a crate below another, nor pops that one's", () => {
    // The second crate is pushed onto the first, which stands in the pit.
    const loft = row("1101", "SB..");
    loft.crates.push({ cell: 2, z: 0 });
    expect(placed(loft, "R")).toEqual([1, [2, 1], [2, 0]]);
    expect(placed(loft, "R2")).toBeNull();
    expect(placed(loft, "R1")).toEqual([1, [2, 2], [2, 0]]);
    // The one below hangs in its bubble: the other rests on it.
    const high = row("2201", "SB..");
    high.crates.push({ cell: 2, z: 0 });
    expect(placed(high, "2R")).toEqual([1, [2, 2], [2, 1]]);
    expect(placed(high, "2R2")).toBeNull();
    expect(placed(high, "2R1")).toBeNull();
  });

  it("never puts a crate onto the flag, in a bubble or not", () => {
    expect(placed(row("000", "SBF"), "R")).toEqual([1, [1, 0]]);
    expect(placed(row("210", "SBF"), "1R")).toEqual([1, [1, 2]]);
  });

  it("without bubbles it is walking and pushing alone", () => {
    const game = gameOf(parseLoft(RISE) as Loft, false);
    expect(search(game, game.start, 10_000).kind).toBe("none");
    expect(game.moves(game.start).some((m) => m.isUse)).toBe(false);
  });

  it("refuses no crate, too many, and one on too high a floor", () => {
    const has = (over: Partial<BubbleData>) =>
      schema.safeParse({ ...RISE, ...over }).success;
    expect(has({ items: [".F..", "....", "S...", "...."] })).toBe(false);
    expect(has({ items: [".F..", "..BB", "SB..", "...."] })).toBe(true);
    expect(has({ items: [".F..", "..BB", "SBB.", "...."] })).toBe(false);
    expect(has({ ground: ["0302", "0100", "0300", "0000"] })).toBe(false);
    expect(has({ items: [".F..", "....", "S+..", "...."] })).toBe(false);
    expect(parseLoft({ ground: "0", items: [] })).toBeNull();
    expect(play(RISE, "RD4").reason).toBe("invalid-submission");
  });
});
