import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { replayRoom } from "../../src/core/room.ts";
import {
  direct,
  idle,
  type MagnetData,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/magnet.ts";
import {
  gameOf,
  type Hall,
  hallOf,
  parseHall,
  reachOf,
} from "../../src/core/types/magnet-sim.ts";

// Rooms written here only, never a real level's.

/** To the far end of the row, the block comes, onto it and up to the flag. */
const PULL: MagnetData = {
  ground: ["0020", "0000", "0000"],
  items: ["..F.", "+...", "..S."],
};
/** The block flies to the edge, below the flag. */
const DRIVE: MagnetData = {
  ground: ["0002", "0000", "0000", "0000"],
  items: ["...F", ".-..", "..S.", "...."],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** A row of heights with its blocks; the walker starts at the S. */
const row = (ground: string, items: string): Hall =>
  hallOf({
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...items],
    start: items.indexOf("S"),
    flag: items.indexOf("F"),
  });
/** Where the blocks are after `moves`, or null when one is refused. */
const blocksOf = (hall: Hall, moves: string) => {
  const { states, isLegal } = replayRoom(gameOf(hall), moves);
  return isLegal
    ? (states.at(-1)?.blocks.map(({ cell, z }) => [cell, z]) ?? null)
    : null;
};

describe("magnet", () => {
  it.each([
    [PULL, "URlLU"],
    [DRIVE, "ULLrRRRU"],
  ])("accepts its own solution, which needs the magnet", (data, moves) => {
    expect(schema.safeParse(data).success).toBe(true);
    expect(play(data, moves)).toEqual({ ok: true });
    const found = solution(data)?.moves ?? "";
    expect(found).toHaveLength(moves.length);
    expect(play(data, found)).toEqual({ ok: true });
    expect([direct(data), idle(data)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(data));
    expect(play(data, moves.slice(0, -1)).reason).toBe("not-solved");
  });

  it("only reaches a block that stands as high as the player", () => {
    // Two levels up nothing is in reach, one step down the block is.
    expect(blocksOf(row("0011", "+..S"), "l")).toBeNull();
    expect(blocksOf(row("0010", "+..S"), "l")).toBeNull();
    expect(blocksOf(row("1001", "+..S"), "l")).toEqual([[2, 0]]);
    expect(blocksOf(row("0000", "+..S"), "l")).toEqual([[2, 0]]);
  });

  it("flies level over a pit and falls only where it stops", () => {
    expect(blocksOf(row("210012", "S-...."), "r")).toBeNull();
    expect(blocksOf(row("110012", "S-...."), "r")).toEqual([[4, 1]]);
    expect(blocksOf(row("110002", "S-...."), "r")).toEqual([[4, 0]]);
  });

  it("stops before the flag, and never lands on it", () => {
    expect(blocksOf(row("00000", "S-..F"), "r")).toEqual([[3, 0]]);
    expect(blocksOf(row("0000", "+.FS"), "l")).toBeNull();
    expect(blocksOf(row("0000", "+F.S"), "l")).toEqual([[2, 0]]);
    expect(blocksOf(row("000", "S-F"), "r")).toBeNull();
  });

  it("refuses a use that moves nothing", () => {
    expect(blocksOf(row("000", "+S."), "l")).toBeNull();
    expect(blocksOf(row("000", "+S."), "r")).toBeNull();
    expect(blocksOf(row("0000", "..S-"), "r")).toBeNull();
  });

  it("leaves a block with another one on it", () => {
    const hall = row("000", "+.S");
    hall.blocks.push({ cell: 0, z: 1 });
    hall.isPulled.push(true);
    const state = { at: 2, blocks: hall.blocks };
    expect(reachOf(hall, state, "L")).toEqual({ n: 0, cells: [1], lane: [] });
  });

  it("counts the block under the player into the height", () => {
    // From the top of one block the other, on the ledge, is in reach.
    expect(blocksOf(row("1000", "+..S"), "l")).toBeNull();
    const hall = row("10000", "+.-S.");
    expect(blocksOf(hall, "Ll")).toEqual([
      [1, 0],
      [2, 0],
    ]);
  });

  it("refuses no block, too many, and one on too high a floor", () => {
    const has = (over: Partial<MagnetData>) =>
      schema.safeParse({ ...PULL, ...over }).success;
    expect(has({ items: ["..F.", "....", "..S."] })).toBe(false);
    expect(has({ items: ["..F.", "+-+.", "..S."] })).toBe(true);
    expect(has({ items: ["..F.", "+-+-", "..S."] })).toBe(false);
    expect(has({ ground: ["0020", "3000", "0000"] })).toBe(false);
    expect(has({ items: ["..F.", "x...", "..S."] })).toBe(false);
    expect(parseHall({ ground: "0", items: [] })).toBeNull();
    expect(play(PULL, "URxLU").reason).toBe("invalid-submission");
  });
});
