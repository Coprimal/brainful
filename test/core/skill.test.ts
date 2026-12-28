import { expect, test } from "vitest";
import {
  bandOf,
  fitLevels,
  guesses,
  pick,
  played,
  START,
  said,
} from "../../src/core/skill.ts";

const byEffort = (efforts: number[], type = "maze") =>
  efforts.map((effort, i) => ({ id: `${type}-${i}`, type, effort }));

test("the rank by effort within the type gives the guess and the band", () => {
  const found = guesses([
    ...byEffort([900, 5, 40]),
    ...byEffort([7], "trail"), // alone in its type: the middle
  ]);
  expect(found.get("maze-0")).toBeCloseTo(0.677, 3);
  expect(found.get("maze-1")).toBeCloseTo(-0.677, 3);
  expect(found.get("maze-2")).toBeCloseTo(0, 9);
  expect(found.get("trail-0")).toBeCloseTo(0, 9);
  expect([...found.values()].map(bandOf)).toEqual([
    "hard",
    "easy",
    "medium",
    "medium",
  ]);
});

test("equal efforts share the mean rank", () => {
  const [low, a, b, high] = guesses(byEffort([1, 2, 2, 5])).values();
  expect(low).toBeCloseTo(-0.805, 3);
  expect(a).toBeCloseTo(0, 9);
  expect(b).toBe(a);
  expect(high).toBeCloseTo(0.805, 3);
});

test("a level without an effort gets the middle of its band", () => {
  const found = guesses([
    { id: "a", type: "maze", difficulty: "easy" },
    { id: "b", type: "maze", difficulty: "medium" },
    { id: "c", type: "maze", difficulty: "hard" },
    { id: "d", type: "maze" },
    { id: "e", type: "maze", effort: 3 }, // ranked without the others
  ]);
  expect([...found.values()]).toEqual([-0.68, 0, 0.68, 0, 0]);
});

test("a fifth is easy, three tenths hard, and a stored guess stays", () => {
  const levels = byEffort(Array.from({ length: 100 }, (_, i) => i));
  const found = guesses(levels);
  const bands = [...found.values()].map(bandOf);
  const count = (band: string) => bands.filter((b) => b === band).length;
  expect(["easy", "medium", "hard"].map(count)).toEqual([20, 50, 30]);

  const stored = levels.map((l, i) => (i === 0 ? { ...l, guess: 0.25 } : l));
  // The other levels are ranked as before.
  expect(guesses(stored)).toEqual(new Map(found).set("maze-0", 0.25));
});

const plays = (id: string, starts: number, solves: number) => ({
  id,
  starts,
  solves,
});

test("without plays a level is as hard as its guess", () => {
  const levels = [
    ...byEffort([900, 5, 40]),
    { id: "a", type: "trail", difficulty: "easy" as const },
    { id: "b", type: "trail", difficulty: "medium" as const },
  ];
  const found = fitLevels(levels, []);
  for (const [id, guess] of guesses(levels)) {
    expect(found.get(id)?.d).toBeCloseTo(guess, 9);
    expect(found.get(id)?.n).toBe(0);
  }
});

test("a level abandoned more than its neighbours moves up", () => {
  const levels = byEffort([1, 2, 3]);
  const found = fitLevels(levels, [
    plays("maze-0", 40, 32),
    plays("maze-1", 40, 8), // guessed in the middle
    plays("maze-2", 40, 30),
  ]);
  const d = levels.map(({ id }) => found.get(id)?.d ?? 0);
  expect(d[1]).toBeGreaterThan(d[2]);
  expect(d[2]).toBeGreaterThan(d[0]);
  expect(found.get("maze-1")?.n).toBe(40);
});

test("a type solved less than the site sits higher", () => {
  const levels = [...byEffort([1, 2]), ...byEffort([1, 2], "trail")];
  const found = fitLevels(levels, [
    ...["maze-0", "maze-1"].map((id) => plays(id, 40, 10)),
    ...["trail-0", "trail-1"].map((id) => plays(id, 40, 30)),
  ]);
  const middle = (type: string) =>
    ((found.get(`${type}-0`)?.d ?? 0) + (found.get(`${type}-1`)?.d ?? 0)) / 2;
  expect(middle("maze")).toBeGreaterThan(0.5);
  expect(middle("trail")).toBeLessThan(-0.5);
});

test("the first report among equal guesses moves its level a little", () => {
  const levels = byEffort([7, 7, 7, 7]);
  const d = fitLevels(levels, [plays("maze-0", 1, 0)]).get("maze-0")?.d;
  expect(d).toBeGreaterThan(0);
  expect(d).toBeLessThan(1);
});

/** Every quarter from -4 to 4, hardest first; the easy ones end at -0.75. */
const ladder = Array.from({ length: 33 }, (_, i) => {
  const d = 4 - i / 4;
  return { id: `d${d}`, difficulty: bandOf(d), d, n: 0 };
});

test("a new player gets the easiest easy level, without one the formula", () => {
  expect(pick(ladder, START, 0)?.d).toBe(-4);
  const others = ladder.filter((l) => l.difficulty !== "easy");
  expect(pick(others, START, 0)?.d).toBe(-0.5); // nearest to a 75% chance
  expect(pick([], START, 0)).toBeUndefined();
});

test("the pick is harder after a solve, easier after a loss or too hard", () => {
  const skill = 0.5;
  const offered = (s: number) => pick(ladder, s, 3)?.d ?? Number.NaN;
  const before = offered(skill);
  expect(before).toBe(-0.5);
  expect(offered(played(skill, 2, 0.5, true))).toBeGreaterThan(before);
  expect(offered(played(skill, 2, 0.5, false))).toBeLessThan(before);
  expect(offered(said(skill, "too-hard"))).toBeLessThan(before);
});
