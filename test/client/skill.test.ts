import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { storeKey } from "../../src/client/store/storage.ts";
import type { LevelEntry } from "../../src/core/level.ts";
import { played, START } from "../../src/core/skill.ts";

const KEY = storeKey("skill");
const LEVELS = (["easy", "medium", "hard"] as const).map(
  (difficulty, i): LevelEntry => ({
    id: difficulty,
    type: "maze",
    no: i + 1,
    difficulty,
    added: "2026-01-01",
    guess: i - 1,
  }),
);
const ALL = ["easy", "medium", "hard"] as const;

/** A new page of the same browser. */
async function page() {
  vi.resetModules();
  return import("../../src/client/store/skill.ts");
}
const kept = () => JSON.parse(localStorage.getItem(KEY) ?? "{}").maze;

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
});
afterEach(() => vi.unstubAllGlobals());

it("counts a level left for another as one loss, and its solve later as a win", async () => {
  const { openType, tried, won } = await page();
  openType("maze", LEVELS, {});
  tried("maze", "medium", {});
  expect(kept()).toEqual({ skill: START, plays: 0, lost: [], open: "medium" });
  tried("maze", "easy", {});
  const lost = played(START, 0, 0, false);
  expect(kept()).toEqual({
    skill: lost,
    plays: 1,
    lost: ["medium"],
    open: "easy",
  });
  tried("maze", "medium", { easy: {} });
  tried("maze", "hard", { easy: {} }); // left a second time: no second loss
  expect(kept()).toMatchObject({ skill: lost, plays: 1, open: "hard" });
  won("maze", "medium");
  expect(kept()).toEqual({
    skill: played(lost, 1, 0, true),
    plays: 2,
    lost: [],
    open: "hard",
  });
});

it("lasts for the page where storage is blocked", async () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
  const { openType, tried, gaveUp, won, said, next } = await page();
  openType("maze", LEVELS, {});
  tried("maze", "easy", {});
  gaveUp("maze", "medium", {});
  won("maze", "easy");
  said("maze", "about-right");
  // The lost one comes last, so it was remembered.
  expect(next("maze", LEVELS, { easy: {} }, ALL)).toBe("hard");
});

it("starts from the solves where nothing is kept, once", async () => {
  const first = await page();
  first.openType("maze", LEVELS, { easy: {}, medium: {}, other: {} });
  const { skill, plays } = kept();
  expect(plays).toBe(2);
  expect(skill).toBeGreaterThan(START);
  const later = await page();
  later.openType("maze", LEVELS, { easy: {}, medium: {} });
  expect(kept()).toMatchObject({ skill, plays: 2 });
});

it("counts a level just won once, also when its solve is saved", async () => {
  const { openType, tried, won } = await page();
  openType("maze", LEVELS, {});
  tried("maze", "easy", {});
  won("maze", "easy");
  won("maze", "easy"); // solved again: the first save had failed
  openType("maze", LEVELS, { easy: {} });
  expect(kept()).toEqual({
    skill: played(START, 0, -1, true),
    plays: 1,
    lost: [],
  });
});

it("never gives a super hard level uninvited", async () => {
  const superhard = (id: string, guess: number): LevelEntry => ({
    ...LEVELS[2],
    id,
    difficulty: "superhard",
    guess,
  });
  // One that a strong player suits best, one easier than the hard level.
  const levels = [...LEVELS, superhard("super", 2), superhard("light", 0.5)];
  const four = [...ALL, "superhard"] as const;
  const rest = { easy: {}, medium: {}, hard: {} };
  for (const plays of [0, 9]) {
    for (let skill = -3; skill <= 3; skill += 0.5) {
      const at = `skill ${skill}, ${plays} plays`;
      const kept = { maze: { skill, plays, lost: [] } };
      localStorage.setItem(KEY, JSON.stringify(kept));
      const { next, easier } = await page();
      expect(ALL, at).toContain(next("maze", levels, {}, ALL));
      expect(next("maze", levels, rest, ALL), at).toBeUndefined();
      for (const playing of ["hard", "super"]) {
        expect(ALL, at).toContain(easier("maze", levels, {}, ALL, playing));
        expect(easier("maze", levels, rest, ALL, playing), at).toBeUndefined();
        // Both are there to be given: only the bands keep them out.
        expect(easier("maze", levels, rest, four, playing), at).toBe("light");
      }
      expect(["super", "light"], at).toContain(
        next("maze", levels, rest, four),
      );
    }
  }
});
