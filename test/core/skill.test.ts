import { expect, test } from "vitest";
import { bandOf, guesses } from "../../src/core/skill.ts";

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
