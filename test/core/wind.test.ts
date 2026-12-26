import { describe, expect, it } from "vitest";
import type { Dir } from "../../src/core/iso.ts";
import type { Level } from "../../src/core/level.ts";
import { replayRoom, search } from "../../src/core/room.ts";
import {
  direct,
  idle,
  schema,
  seen,
  solution,
  verify,
  type WindData,
} from "../../src/core/types/wind.ts";
import {
  type Cliff,
  cliffOf,
  gameOf,
  glideOf,
  parseCliff,
} from "../../src/core/types/wind-sim.ts";

// Rooms written here only, never a real level's.

/** Fetch the gem, walk onto the fan, glide left onto the flag. */
const LOOP: WindData = {
  ground: ["0030", "0000", "0000"],
  items: ["..FW", "G...", ".S.."],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** A row of heights; the walker starts at the S. */
const row = (ground: string, items: string): Cliff =>
  cliffOf({
    w: ground.length,
    h: 1,
    ground: [...ground].map(Number),
    items: [...items],
    start: items.indexOf("S"),
    flag: items.indexOf("F"),
  });
/** Where the walker is after `moves` and which gems are left; null: refused. */
const placed = (cliff: Cliff, moves: string) => {
  const { states, isLegal } = replayRoom(gameOf(cliff), moves);
  const last = states.at(-1);
  return isLegal && last ? [last.at, ...last.left] : null;
};
const way = (cliff: Cliff, at: number, dir: Dir) =>
  glideOf(cliff, at, dir)?.map(({ cell, z }) => [cell, z]) ?? null;

describe("wind", () => {
  it("accepts its own solution, which needs the fan", () => {
    expect(schema.safeParse(LOOP).success).toBe(true);
    expect(play(LOOP, "ULRRRUL")).toEqual({ ok: true });
    const found = solution(LOOP)?.moves ?? "";
    expect(found).toHaveLength(7);
    expect(play(LOOP, found)).toEqual({ ok: true });
    expect([direct(LOOP), idle(LOOP)]).toEqual([true, false]);
    expect(["home", "turned"]).toContain(seen(LOOP));
  });

  it("does not win on the flag with a gem left", () => {
    expect(play(LOOP, "URRUL").reason).toBe("not-solved");
  });

  it("loses a step a cell and lands on the first floor that meets it", () => {
    const cliff = row("300000", "S....F");
    expect(way(cliff, 0, "R")).toEqual([
      [1, 2],
      [2, 1],
      [3, 0],
    ]);
    expect(placed(cliff, "R")).toEqual([3]);
    // A floor one step lower meets it at once, one as high as it later on.
    expect(way(row("30200", "S...F"), 0, "R")).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it("drops before a floor higher than it, and at the edge", () => {
    expect(way(row("30030", "S...F"), 0, "R")).toEqual([
      [1, 2],
      [2, 1],
      [2, 0],
    ]);
    expect(way(row("300", "S.F"), 0, "R")).toEqual([
      [1, 2],
      [2, 1],
      [2, 0],
    ]);
  });

  it("walks off an edge of one step, glides off one of two", () => {
    expect(way(row("100", "S.F"), 0, "R")).toBeNull();
    expect(placed(row("100", "S.F"), "R")).toEqual([1]);
    expect(placed(row("2000", "S..F"), "R")).toEqual([2]);
    expect(placed(row("020", "S.F"), "R")).toBeNull();
  });

  it("is lifted by a fan, on foot and in the air", () => {
    // Three over the fan's floor: the block of three is right there.
    const cliff = row("0030", "SW.F");
    expect(placed(cliff, "R")).toEqual([1]);
    expect(way(cliff, 1, "R")).toEqual([[2, 3]]);
    // Over the edge of the board there is nowhere to go.
    expect(way(row("00", "WS"), 0, "L")).toBeNull();
    // It is caught in the middle of a glide.
    expect(way(row("30000", "S.W.F"), 0, "R")).toEqual([
      [1, 2],
      [2, 1],
      [2, 3],
    ]);
  });

  it("swaps the fans when somebody flies off one", () => {
    // The first fan stops, the second one catches the walker.
    const cliff = row("000300", "WSO.F.");
    expect(way(cliff, 0, "R")).toEqual([
      [1, 2],
      [2, 1],
      [2, 3],
    ]);
    // Nothing lifts who walks onto it before.
    expect(placed(cliff, "R")).toEqual([2]);
    expect(gameOf(cliff).moves({ at: 2, left: [] })).toHaveLength(1);
    // Off the second one the first blows again, so on foot it lifts again.
    const back = replayRoom(gameOf(cliff), "LRLR");
    expect(back.states.map((s) => [s.at, s.isSwapped ?? false])).toEqual([
      [1, false],
      [0, false],
      [2, true],
      [0, false],
      [2, true],
    ]);
  });

  it("keeps the fans when somebody glides off a block", () => {
    const cliff = row("300003", "S..O.W");
    expect(placed(cliff, "R")).toEqual([3]);
    expect(replayRoom(gameOf(cliff), "R").states.at(-1)?.isSwapped).toBeFalsy();
  });

  it("does not take a gem it flies over", () => {
    expect(placed(row("300000", "SG...F"), "R")).toEqual([3, 1]);
    expect(placed(row("300000", "S..G.F"), "R")).toEqual([3]);
  });

  it("without the wind it is walking and falling alone", () => {
    const game = gameOf(parseCliff(LOOP) as Cliff, false);
    expect(search(game, game.start, 10_000).kind).toBe("none");
    expect(placed(row("3000", "S..F"), "R")).toEqual([3]);
    const plain = gameOf(row("3000", "S..F"), false);
    expect(replayRoom(plain, "R").states.at(-1)?.at).toBe(1);
  });

  it("refuses no fan, too many, and what is no room", () => {
    const has = (over: Partial<WindData>) =>
      schema.safeParse({ ...LOOP, ...over }).success;
    expect(has({ items: ["..F.", "G...", ".S.."] })).toBe(false);
    expect(has({ items: ["..FW", "GWW.", ".S.."] })).toBe(true);
    expect(has({ items: ["..FW", "GWWW", ".S.."] })).toBe(false);
    expect(has({ items: ["..FW", "GOOO", ".S.."] })).toBe(true);
    expect(has({ items: ["..FO", "G...", ".S.."] })).toBe(false);
    expect(has({ items: ["G.FW", "GGGG", ".S.."] })).toBe(false);
    expect(has({ items: ["..FW", "GB..", ".S.."] })).toBe(false);
    expect(parseCliff({ ground: "0", items: [] })).toBeNull();
    expect(play(LOOP, "UX").reason).toBe("invalid-submission");
  });
});
