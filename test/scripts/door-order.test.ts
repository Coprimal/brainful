import { describe, expect, it } from "vitest";
import { nextDoors } from "../../scripts/door-order.ts";
import type { LevelEntry } from "../../src/core/level.ts";

type DoorLevel = Pick<LevelEntry, "id" | "type" | "difficulty">;

// Made up, not levels/: a later batch of one type may break the rules there.
const batch = (name: string): DoorLevel[] =>
  Array.from({ length: 20 }, (_, i) => `type-${i}`).flatMap((type) =>
    (["easy", "medium", "hard"] as const).map((difficulty) => ({
      id: `${name}-${type}-${difficulty}`,
      type,
      difficulty,
    })),
  );

const ids = (levels: readonly DoorLevel[]) => levels.map((l) => l.id).sort();

function expectPaced(order: readonly string[], levels: readonly DoorLevel[]) {
  const doors = order.map((id) => levels.find((l) => l.id === id));
  expect(doors.slice(0, 5).map((d) => d?.difficulty)).toEqual(
    Array(5).fill("easy"),
  );
  for (let i = 0; i < doors.length; i++) {
    const pair = doors.slice(i, i + 2).map((d) => d?.difficulty);
    expect(pair).not.toEqual(["hard", "hard"]);
    const ten = doors.slice(i, i + 10).map((d) => d?.type);
    expect(new Set(ten).size).toBe(ten.length);
  }
}

describe("nextDoors", () => {
  const first = batch("a");
  const order = nextDoors([], first);

  it("keeps every pacing rule, also from the old doors to the new ones", () => {
    expect([...order].sort()).toEqual(ids(first));
    expectPaced(order, first);

    const all = [...first, ...batch("b")];
    const longer = [...order, ...nextDoors(order, all)];
    expect([...longer].sort()).toEqual(ids(all));
    expectPaced(longer, all);
  });

  it("only appends, and places every level of a batch that breaks the rules", () => {
    const same = Array.from({ length: 12 }, (_, i) => ({
      id: `c-${i}`,
      type: "type-0",
      difficulty: "hard" as const,
    }));
    const added = nextDoors(order, [...first, ...same]);
    expect([...added].sort()).toEqual(ids(same));
  });

  it("makes every other level a door, never a super hard one", () => {
    const superhard: DoorLevel = {
      id: "d-superhard",
      type: "type-0",
      difficulty: "superhard",
    };
    expect(nextDoors([], [superhard, ...first]).sort()).toEqual(ids(first));
  });
});
