import { describe, expect, it } from "vitest";
import { planBatch } from "../../scripts/level-batch.ts";
import { allowedBand, withBands } from "../../scripts/level-files.ts";
import { type Generator, makeBatch } from "../../scripts/level-generator.ts";
import { canonical } from "../../src/core/canonical.ts";
import type { Difficulty, LevelSource } from "../../src/core/level.ts";
import { direct } from "../../src/core/types/slide.ts";
import { isSolved, slide } from "../../src/core/types/slide-sim.ts";

const PROMPT = { en: "Do it.", vi: "Làm đi." };
const handMade = (type: string, data: unknown): LevelSource => ({
  id: "x-e01",
  type,
  prompt: PROMPT,
  credit: { name: "Test" },
  data,
});

/** Lanterns to switch off. On these sizes each board has one solution. */
const lanterns = (rows: string[]) => ({
  w: rows[0].length,
  h: rows.length,
  start: rows,
  target: rows.map((row) => ".".repeat(row.length)),
});
const mirrored = (rows: string[]) =>
  rows.map((row) => [...row].reverse().join(""));
/** Equal for a board and its mirror image. */
const sameLanterns = (data: unknown) => {
  const { start } = data as { start: string[] };
  return [start, mirrored(start)].map((rows) => rows.join("/")).sort()[0];
};
/** `lights` allows every band for every board. */
const lights = (w: number, h: number): Generator => ({
  make(next) {
    const rows = Array.from({ length: h }, () =>
      Array.from({ length: w }, () => ".*"[Math.floor(next() * 2)]).join(""),
    );
    const effort = rows.join("").replaceAll(".", "").length;
    return effort > 0 ? { data: lanterns(rows), effort } : { no: "dark" };
  },
  same: sameLanterns,
});

const lightsBatch = (more: Partial<Parameters<typeof makeBatch>[0]> = {}) =>
  makeBatch({
    type: "lights",
    generator: lights(4, 3),
    seed: "test",
    count: 20,
    start: 1,
    handMade: [handMade("lights", lanterns(["*...", "....", "...."]))],
    known: [],
    ...more,
  });

/** Three rows of tiles, a few moves from the goal or many. */
const tiles = (next: () => number, isNear: boolean) => {
  let board: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  for (let n = isNear ? 4 : 40; n > 0; n--) {
    const tile = 1 + Math.floor(next() * 8);
    board = slide(board, 3, tile) ?? board;
  }
  if (isSolved(board)) return { no: "solved" };
  const data = {
    rows: [0, 3, 6].map((from) => board.slice(from, from + 3)),
  };
  // The wrong way round: the driver has to put it right.
  return { data, effort: direct(data) ? 9999 : 0 };
};
/** `slide` has super hard levels. */
const slideBatch = (count: number, more: Partial<Generator> = {}) =>
  makeBatch({
    type: "slide",
    generator: {
      make: (next, aim) => tiles(next, aim === "easy" || next() < 0.5),
      superhard: (next) => tiles(next, false),
      same: canonical,
      ...more,
    },
    seed: "test",
    count,
    start: 1,
    handMade: [
      handMade("slide", {
        rows: [
          [1, 2, 3],
          [4, 5, 6],
          [7, 0, 8],
        ],
      }),
    ],
    known: [],
  });

describe("makeBatch", () => {
  it("gives the same files again, and the same boards from another start", () => {
    const first = lightsBatch();
    const boards = (batch: typeof first) =>
      batch.files.map(({ effort, data }) => ({ effort, data }));
    expect(JSON.stringify(lightsBatch().files)).toBe(
      JSON.stringify(first.files),
    );
    const later = lightsBatch({ start: 301 });
    expect(boards(later)).toEqual(boards(first));
    expect([first, later].map(({ files }) => files.at(-1)?.id)).toEqual([
      "gen-lights-0020",
      "gen-lights-0320",
    ]);
  });

  it("gives a level the same band here, on a blind server and in a load", () => {
    const { files, summary } = lightsBatch({ count: 300 });
    const { rows } = planBatch({
      levels: files,
      earlier: [],
      handMadeKeys: new Map(),
      seed: "lights",
    });
    const loaded = new Map(rows.map((row) => [row.id, row.difficulty]));
    const served = withBands(files).map((file) => file.difficulty);
    expect(files.map((file) => loaded.get(file.id))).toEqual(served);
    const count = (band: Difficulty) =>
      served.filter((other) => other === band).length;
    expect([count("easy"), count("medium"), count("hard")]).toEqual([
      60, 150, 90,
    ]);
    expect(summary).toBe("lights: 300 levels (60 easy, 150 medium, 90 hard)");
  });

  it("refuses a prompt that no hand-made level has", () => {
    const { make, same } = lights(4, 3);
    const naming = (prompt: string): Generator => ({
      make: (next, aim) => ({ ...make(next, aim), prompt }),
      same,
    });
    expect(
      lightsBatch({ generator: naming("Do it.") }).files[0].prompt,
    ).toEqual(PROMPT);
    expect(() => lightsBatch({ generator: naming("Do that.") })).toThrow(
      'no hand-made level has the prompt "Do that."',
    );
  });

  it("makes no hand-made or known board again, and tells them first", () => {
    // A row of four has 9 boards that are no mirror images of each other.
    const taken = [lanterns(["*..."]), lanterns([".***"])];
    const told: unknown[] = [];
    const { files } = lightsBatch({
      generator: {
        ...lights(4, 1),
        make(next, aim) {
          told.push("make");
          return lights(4, 1).make(next, aim);
        },
        known: (data) => told.push(data),
      },
      count: 7,
      handMade: [handMade("lights", taken[0])],
      known: [taken[1]],
    });
    const made = files.map((file) => sameLanterns(file.data));
    expect(new Set([...made, ...taken.map(sameLanterns)]).size).toBe(9);
    expect(told.slice(0, 3)).toEqual([...taken, "make"]);
    expect(told.slice(3).every((entry) => entry === "make")).toBe(true);
  });

  it("ranks a board that may not be easy above all that may", () => {
    const { files } = slideBatch(20);
    const efforts = (isEasy: boolean) =>
      files
        .filter((file) => (allowedBand(file, "easy") === "easy") === isEasy)
        .map((file) => file.effort);
    // More than the easy band's 4, so some of them were not made for it.
    expect(efforts(true).length).toBeGreaterThan(4);
    expect(efforts(false).length).toBeGreaterThan(0);
    expect(Math.min(...efforts(false))).toBeGreaterThan(
      Math.max(...efforts(true)),
    );
  });

  it("marks the boards of the fourth recipe and ranks them above all others", () => {
    const { files, summary } = slideBatch(10);
    expect(summary).toBe(
      "slide: 10 levels (2 easy, 5 medium, 2 hard, 1 superhard)",
    );
    const efforts = (isMarked: boolean) =>
      files
        .filter((file) => (file.difficulty === "superhard") === isMarked)
        .map((file) => file.effort);
    expect(efforts(true)).toHaveLength(1);
    expect(Math.min(...efforts(true))).toBeGreaterThan(
      Math.max(...efforts(false)),
    );
  });

  it("wants a fourth recipe for exactly the types with super hard levels", () => {
    expect(() =>
      lightsBatch({
        generator: { ...lights(4, 3), superhard: () => ({ no: "none" }) },
      }),
    ).toThrow(
      "lights: its generator has a super hard recipe, but the type has no such levels",
    );
    expect(() => slideBatch(10, { superhard: undefined })).toThrow(
      "slide: the type has super hard levels, but its generator has no recipe for them",
    );
  });
});
