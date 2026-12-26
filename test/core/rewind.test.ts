import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom, search } from "../../src/core/room.ts";
import {
  direct,
  idle,
  type RewindData,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/rewind.ts";
import {
  gameOf,
  parseYard,
  type Yard,
  yardOf,
} from "../../src/core/types/rewind-sim.ts";

// Rooms written here only, never a real level's.

/** Push the crate off, ride it back, then push it up to the high floor. */
const RIDE: RewindData = {
  ground: ["2132", "2020", "2000", "2000"],
  items: ["..F.", "...S", "...B", "...."],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** A row of heights with its crates; the walker starts at the S. */
const row = (ground: string, items: string): Yard =>
  yardOf({
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...items],
    start: items.indexOf("S"),
    flag: items.indexOf("F"),
  });
/** Where all are after `moves`, or null when one is refused. */
const placed = (yard: Yard, moves: string) => {
  const { states, isLegal } = replayRoom(gameOf(yard), moves);
  const last = states.at(-1);
  if (!isLegal || !last) return null;
  return [last.at, ...last.crates.map(({ cell, z }) => [cell, z])];
};

describe("rewind", () => {
  it("accepts its own solution, which needs a crate sent back", () => {
    expect(schema.safeParse(RIDE).success).toBe(true);
    expect(play(RIDE, "DD1DUUUL")).toEqual({ ok: true });
    const found = solution(RIDE)?.moves ?? "";
    expect(found).toHaveLength(8);
    expect(play(RIDE, found)).toEqual({ ok: true });
    expect([direct(RIDE), idle(RIDE)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(RIDE));
    expect(play(RIDE, "DD1DUUU").reason).toBe("not-solved");
  });

  it("sends a crate back up to where it fell from, once", () => {
    const yard = row("11100", ".SB..");
    expect(placed(yard, "R")).toEqual([2, [3, 0]]);
    // Its old place is under the player: they must step off it first.
    expect(placed(yard, "R1")).toBeNull();
    expect(placed(yard, "RL1")).toEqual([1, [2, 1]]);
    expect(placed(yard, "RL11")).toBeNull();
    // It remembers the last push only.
    expect(placed(yard, "RL1RL1")).toEqual([1, [2, 1]]);
    expect(placed(row("00000", ".SB.."), "RRL1")).toEqual([2, [3, 0]]);
    expect(placed(row("00000", ".SB.."), "RRL11")).toBeNull();
  });

  it("takes the player along who stands on it", () => {
    // Against the end of the row it is climbed; then it goes back with them.
    const yard = row("0000", "SB..");
    expect(placed(yard, "RRR")).toEqual([3, [3, 0]]);
    expect(placed(yard, "RRR1")).toEqual([2, [2, 0]]);
    // Up the step it fell from, too.
    expect(placed(row("110", "SB."), "RR1")).toEqual([1, [1, 1]]);
  });

  it("stays while it carries another crate, or its old place is not free", () => {
    // The first crate falls into the pit, the second one comes to lie on it.
    const yard = row("11101", "SB...");
    yard.crates.push({ cell: 3, z: 0, was: { cell: 4, z: 1 } });
    expect(placed(yard, "2")).toEqual([0, [1, 1], [4, 1]]);
    expect(placed(yard, "RR")).toEqual([2, [3, 1], [3, 0]]);
    expect(placed(yard, "RR2")).toBeNull();
    expect(placed(yard, "RRL12")).toEqual([1, [2, 1], [4, 1]]);
    // A crate on the old place: neither free nor as high as it was.
    const full = row("0000", "S.B.");
    full.crates.push({ cell: 3, z: 0, was: { cell: 2, z: 0 } });
    expect(placed(full, "2")).toBeNull();
  });

  it("never puts a crate onto the flag", () => {
    expect(placed(row("000", "SBF"), "R")).toEqual([1, [1, 0]]);
  });

  it("without the way back it is walking and pushing alone", () => {
    const game = gameOf(parseYard(RIDE) as Yard, false);
    expect(search(game, game.start, 10_000).kind).toBe("none");
  });

  it("refuses no crate, too many, and one on too high a floor", () => {
    const has = (over: Partial<RewindData>) =>
      schema.safeParse({ ...RIDE, ...over }).success;
    expect(has({ items: ["..F.", "...S", "....", "...."] })).toBe(false);
    expect(has({ items: ["..F.", "...S", "..BB", "...."] })).toBe(true);
    expect(has({ items: ["..F.", "...S", ".BBB", "...."] })).toBe(false);
    expect(has({ ground: ["2132", "2020", "2003", "2000"] })).toBe(false);
    expect(has({ items: ["..F.", "...S", "..+B", "...."] })).toBe(false);
    expect(parseYard({ ground: "0", items: [] })).toBeNull();
    expect(play(RIDE, "DD3").reason).toBe("invalid-submission");
  });
});
