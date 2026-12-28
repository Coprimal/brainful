import { afterEach, expect, it } from "vitest";
import { nextDoors } from "../../scripts/door-order.ts";
import { puzzleOfDay, trio } from "../../src/core/economy/daily.ts";
import { TYPE_PRICE, TYPE_PRICES } from "../../src/core/economy/rules.ts";
import { registry } from "../../src/core/registry.ts";

// The 67 types that were there before new ones had to be bought. Never add to
// this list: a new type goes into TYPE_PRICES (src/core/economy/rules.ts).
const FREE = `acorn answer balance beam blocks bounce bubble cards chess climb
  combo cubes echo eras faces fence flags fleet gates gears gems hanoi ink jump
  knight labyrinth latin lift lights link magnet matrix maze mines mirror
  nonogram patch pegs pin pipes push pyramid rails recall rewind river robot
  roll scales sequence shadow shift sight sink slice slide stroke sudoku6 sums
  swap tetra trail twins twist water wheel wind`.split(/\s+/);

afterEach(() => {
  delete TYPE_PRICES.dear;
});

it("the first 67 types are free, and every later one has a price", () => {
  expect(FREE).toHaveLength(67);
  const later = Object.keys(registry).filter((type) => !FREE.includes(type));
  expect(Object.keys(TYPE_PRICES).sort()).toEqual(later.sort());
});

it("no daily pick and no door is of a type that has to be bought", () => {
  const levels = ["free", "dear"].flatMap((type) =>
    (["easy", "medium", "hard"] as const).map((difficulty) => ({
      id: `${type}-${difficulty}`,
      type,
      difficulty,
      added: "2027-01-01",
    })),
  );
  TYPE_PRICES.dear = TYPE_PRICE;
  for (let d = 10; d < 30; d++) {
    const day = `2027-01-${d}`;
    const picks = [puzzleOfDay(levels, day), ...trio(levels, day)];
    expect(picks.map((l) => l?.type)).toEqual(Array(4).fill("free"));
  }
  expect(nextDoors([], levels).sort()).toEqual([
    "free-easy",
    "free-hard",
    "free-medium",
  ]);
});
