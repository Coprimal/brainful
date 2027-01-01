import { describe, expect, it, vi } from "vitest";
import { planBatch } from "../../scripts/level-batch.ts";
import { allowedBand, withBands } from "../../scripts/level-files.ts";
import { type Generator, makeBatch } from "../../scripts/level-generator.ts";
import { canonical } from "../../src/core/canonical.ts";
import { random } from "../../src/core/economy/daily.ts";
import type { Difficulty, LevelSource } from "../../src/core/level.ts";
import { direct } from "../../src/core/types/slide.ts";
import { isSolved, slide } from "../../src/core/types/slide-sim.ts";
import { shuffler } from "../../src/core/vary.ts";

/**
 * `lights` without its easy rule, so that it allows every band for every board
 * of these tests.
 */
vi.mock("../../src/core/registry.ts", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("../../src/core/registry.ts")>();
  return {
    ...real,
    levelType: (type: string) => {
      const found = real.levelType(type);
      return found && type === "lights"
        ? { ...found, direct: undefined }
        : found;
    },
  };
});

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

/** Well-known flags of which no two look alike: each round of them is easy. */
const FLAGS = ["br", "ca", "fr", "gb", "gr", "in", "jp", "us", "vn", "za"];
/** `flags` needs a time limit on medium and hard levels, and has none on easy. */
const LIMITS: Partial<Record<Difficulty, number>> = { medium: 120, hard: 60 };
const flagRound = (next: () => number) => {
  const codes = shuffler(next)(FLAGS);
  const questions = codes.slice(0, 6).map((ask, i) => ({
    ask,
    others: codes.slice(i + 1, i + 4),
  }));
  return { show: "name", questions };
};

const litIn = (data: unknown) =>
  (data as { start: string[] }).start.join("").replaceAll(".", "").length;

/** A lantern more for each harder aim, so that they rank as they should. */
const ownBands = (more: Partial<Parameters<typeof makeBatch>[0]> = {}) => {
  const lit = { easy: [1, 2], medium: [3, 4], hard: [5, 12] };
  const generator: Generator = {
    make(next, aim) {
      const made = lights(4, 3).make(next, aim);
      if ("no" in made) return made;
      const [least, most] = lit[aim];
      const isFine = made.effort >= least && made.effort <= most;
      return isFine ? made : { no: "another aim" };
    },
    same: sameLanterns,
    bands: { easy: 1, medium: 2, hard: 7 },
  };
  return lightsBatch({ generator, count: 10, ...more });
};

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

  it("writes the time limit of a board into its file", () => {
    const { files } = makeBatch({
      type: "flags",
      generator: {
        make: (next, aim) => ({
          data: flagRound(next),
          effort: { easy: 1, medium: 2, hard: 3 }[aim],
          timeLimit: LIMITS[aim],
        }),
        same: canonical,
      },
      seed: "test",
      count: 10,
      start: 1,
      handMade: [handMade("flags", flagRound(random("hand-made")))],
      known: [],
    });
    const levels = withBands(files);
    expect(levels.map((level) => level.difficulty)).toEqual([
      ...Array(2).fill("easy"),
      ...Array(5).fill("medium"),
      ...Array(3).fill("hard"),
    ]);
    for (const { difficulty, timeLimit } of levels) {
      expect(timeLimit).toBe(LIMITS[difficulty]);
    }
    expect(files.filter((file) => "timeLimit" in file)).toHaveLength(8);
  });

  it("makes a type's own number of each band and marks every file", () => {
    const { files, summary } = ownBands();
    expect(files.map((file) => file.difficulty)).toEqual([
      "easy",
      ...Array(2).fill("medium"),
      ...Array(7).fill("hard"),
    ]);
    expect(summary).toBe("lights: 10 levels (1 easy, 2 medium, 7 hard)");
    expect(() => ownBands({ count: 9 })).toThrow(
      "lights: its bands add up to 10 levels, not 9",
    );
  });

  it("refuses own bands in which a hard board ranks below a medium one", () => {
    const { make, same } = lights(4, 3);
    const efforts = { easy: 1, medium: 3, hard: 2 };
    const generator: Generator = {
      make: (next, aim) => ({ ...make(next, aim), effort: efforts[aim] }),
      same,
      bands: { easy: 1, medium: 2, hard: 7 },
    };
    expect(() => ownBands({ generator })).toThrow(
      "its band is hard, hard, medium (served, loaded, by rank)",
    );
  });

  it("reports boards that are not as hard as their recipe or the hand-made levels", () => {
    const { make, same } = lights(4, 3);
    const efforts = { easy: 5, medium: 5, hard: 9 };
    const lines = (more: Partial<Generator> = {}) => {
      const { files, report } = lightsBatch({
        generator: {
          make(next, aim) {
            const made = make(next, aim);
            if ("no" in made || made.effort === efforts[aim]) return made;
            return { no: "other" };
          },
          same,
          ...more,
        },
        handMade: [
          {
            ...handMade("lights", lanterns(["****", "*...", "...."])),
            difficulty: "easy",
          },
          { ...handMade("lights", lanterns(["*...", "...."])), id: "x-e02" },
        ],
      });
      const text = report({ commit: "abc", boardsAMinute: 1 });
      return { files, lines: text.split("\n") };
    };
    const { files, lines: plain } = lines();
    // Made one aim after the other: 4 easy, 10 medium, 6 hard.
    const astray = withBands(files).filter(
      ({ difficulty }, i) =>
        difficulty !== (i < 4 ? "easy" : i < 14 ? "medium" : "hard"),
    );
    expect(astray.length).toBeGreaterThan(0);
    const from = plain.findIndex((line) => line.startsWith("- bands:")) + 1;
    expect(plain.slice(from, from + 3)).toEqual([
      `- boards whose band is not their aim: ${astray.length}`,
      "- aims that overlap: easy up to 5, medium from 5",
      "- hand-made: not measured",
    ]);

    const { lines: measured } = lines({ effortOf: litIn });
    expect(measured.slice(from + 2, from + 4)).toEqual([
      "- hand-made: x-e01 easy 5, x-e02 without a band 1",
      "- boards easier than a hand-made level of the band below: 10",
    ]);
  });

  it.each([Number.NaN, 99])(
    "stops when effortOf says %s for a board that make gave another effort",
    (wrong) => {
      const { make, same } = lights(4, 3);
      let asked = 0;
      const generator: Generator = {
        make: (next, aim) => ({ ...make(next, aim), effort: 7 }),
        same,
        // The first one asked about is the hand-made level.
        effortOf: () => (asked++ === 0 ? 1 : wrong),
      };
      expect(() => lightsBatch({ generator })).toThrow(
        `lights: the generator gives a board the effort 7, but its effortOf says ${wrong}`,
      );
    },
  );

  it("measures the hand-made levels before it makes a board", () => {
    let tries = 0;
    const generator: Generator = {
      make() {
        tries++;
        return { no: "none" };
      },
      same: sameLanterns,
      effortOf: () => 1.5,
    };
    expect(() => lightsBatch({ generator })).toThrow(
      "lights: effortOf gives the hand-made level x-e01 1.5, not a whole number from 0 up",
    );
    expect(tries).toBe(0);
  });

  it("refuses a time limit that the load would refuse", () => {
    const { make, same } = lights(4, 3);
    const generator: Generator = {
      make: (next, aim) => ({ ...make(next, aim), timeLimit: 20 }),
      same,
    };
    expect(() => lightsBatch({ generator })).toThrow(
      /gen-lights-0001: timeLimit: Too small/,
    );
  });

  it("refuses a time limit on a board whose band is not its aim", () => {
    const { make, same } = lights(4, 3);
    const efforts = { easy: 1, medium: 3, hard: 2 };
    const generator: Generator = {
      make: (next, aim) => ({
        ...make(next, aim),
        effort: efforts[aim],
        ...(aim === "hard" && { timeLimit: 60 }),
      }),
      same,
    };
    // The 6 hard boards rank below the 10 medium ones, so all are medium.
    expect(() => lightsBatch({ generator })).toThrow(
      /gen-lights-0015: its time limit is for hard, but its band is medium/,
    );
  });
});
