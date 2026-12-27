import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readLevelFiles } from "../../scripts/level-files.ts";
import { readVerdicts } from "../../scripts/verdicts.ts";
import type { Level } from "../../src/core/level.ts";
import { rateBy } from "../../src/core/rating.ts";
import { levelType } from "../../src/core/registry.ts";
import * as nonogram from "../../src/core/types/nonogram.ts";
import * as trail from "../../src/core/types/trail.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

// Boards with more than one solution, written here only.
const TRAIL = {
  w: 3,
  h: 3,
  clues: [
    { x: 0, y: 0, n: 1 },
    { x: 2, y: 2, n: 2 },
  ],
};
const PIXEL = { w: 2, h: 2, rows: [[1], [1]], cols: [[1], [1]] };

describe("rating", () => {
  it("gives a score on a cut the harder label", () => {
    const label = (score: number) =>
      rateBy(score, [20, 50], { en: "", vi: "" }).difficulty;
    expect([19, 20, 49, 50].map(label)).toEqual([
      "easy",
      "medium",
      "medium",
      "hard",
    ]);
  });

  it("never takes a spent budget for an answer", () => {
    expect(trail.rate(TRAIL, 1)).toBe("unrated");
    const known = trail.solution(TRAIL);
    const seen = new Set<string>();
    for (let budget = 1; budget <= 200; budget++) {
      const r = trail.another(TRAIL, known, budget);
      seen.add(typeof r === "string" ? r : "another");
    }
    // Too few steps to find the second path, then enough; never "unique".
    expect([...seen]).toEqual(["unknown", "another"]);
    const picture = nonogram.solution(PIXEL);
    expect(nonogram.another(PIXEL, picture, 1)).toBe("unknown");
  });

  it.each([
    ["trail", trail, TRAIL],
    ["nonogram", nonogram, PIXEL],
  ])("finds a second solution of a %s board", (_name, type, data) => {
    const known = type.solution(data);
    const other = type.another(data, known);
    if (typeof other === "string") throw new Error(other);
    expect(other.submission).not.toEqual(known);
    const level = { data } as unknown as Level;
    expect(type.verify(level, other.submission)).toEqual({ ok: true });
  });

  it("counts a maze's key only when it is a detour", () => {
    const score = (...rows: string[]) => {
      const rating = levelType("maze")?.rate?.({ rows });
      return typeof rating === "object" ? rating.score : null;
    };
    expect(score("SaAbBcCdDE")).toBe(1);
    expect(score("aS.AE")).toBe(21);
    // One trip for both keys
    expect(score("abS.ABE")).toBe(21);
    // The same when the trip is a loop
    expect(score(".ab.###", ".##.###", "S...ABE")).toBe(24);
    expect(score(".a..###", ".##.###", "S...A.E")).toBe(24);
  });

  it("agrees with the blind verdicts on One Stroke", () => {
    // Of the round that tested the cuts; r3-c1 is a figure they were made from.
    const round = readVerdicts(ROOT, "stroke").filter(
      ({ id }) => id.startsWith("r3-") && id !== "r3-c1",
    );
    expect(round).toHaveLength(8);
    const right = round.filter(({ data, verdict }) => {
      const rating = levelType("stroke")?.rate?.(data);
      return typeof rating === "object" && rating.difficulty === verdict;
    });
    expect(right.length).toBeGreaterThanOrEqual(7);
    expect(levelType("stroke")?.rate?.({ dots: [], lines: [] })).toBe(
      "unrated",
    );
  });

  // The samples only: an estimate must not refuse a level someone adds later.
  // Of the types with an editor: there the estimate decides the label.
  it("keeps the label of the sample levels of a rated type", () => {
    const rated = readLevelFiles(ROOT).flatMap(({ file }) => {
      if (!/-[emh]01$/.test(file.id)) return [];
      const type = levelType(file.type);
      const rating = type?.creatable && type.rate?.(file.data);
      return rating ? [{ file, rating }] : [];
    });
    expect(new Set(rated.map(({ file }) => file.type))).toEqual(
      new Set(["trail", "nonogram", "maze"]),
    );
    for (const { file, rating } of rated) {
      expect(rating, file.id).toMatchObject({ difficulty: file.difficulty });
    }
  });
});
