import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  type BeamData,
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/beam.ts";
import { levelProblem, through, trace } from "../../src/core/types/beam-sim.ts";

// Boards written here only, never a real level's.

/** One pillar lifts the light two levels up, when its lower end faces west. */
const LIFT: BeamData = {
  n: 3,
  light: { side: "W", at: 1, z: 0 },
  pillars: [{ x: 1, y: 1, pieces: "u.d", turns: [0, 0, 2], start: 1 }],
  crystals: [{ x: 2, y: 1, z: 2 }],
};

const level = (data: unknown) => ({ data }) as unknown as Level;

describe("beam light", () => {
  it("bends in each kind of piece, both ways, and stops at its back", () => {
    // Level bends join west with north and east with south, then the others.
    expect([0, 1, 2, 3].map((q) => through("t", q, "E"))).toEqual([
      "N",
      "S",
      "N",
      "S",
    ]);
    expect(through("t", 0, "S")).toBe("W");
    expect(through("t", 0, "W")).toBe("S");
    expect(through("t", 0, "A")).toBeNull();
    // Facing west: light going east goes up, light coming down goes west.
    expect(through("u", 3, "E")).toBe("A");
    expect(through("u", 3, "B")).toBe("W");
    expect(through("u", 1, "E")).toBeNull();
    expect(through("u", 3, "A")).toBeNull();
    expect(through("d", 3, "E")).toBe("B");
    expect(through("d", 3, "A")).toBe("W");
    expect(through(".", 0, "A")).toBe("A");
    // A mirror is a tube of the same bend.
    expect(through("T", 1, "E")).toBe("S");
    expect(through("U", 3, "E")).toBe("A");
  });

  it("goes up inside a pillar and on over the board", () => {
    const way = trace(LIFT, [3]).map((r) => `${r.x}${r.y}${r.z}${r.to}`);
    expect(way).toEqual(["010E", "110A", "111A", "112E", "212E"]);
    // Turned away it stops at the tube.
    expect(trace(LIFT, [1]).at(-1)).toMatchObject({ x: 1, z: 0, to: null });
  });
});

describe("beam verify", () => {
  it("accepts its own solution, and no crystal left dark", () => {
    expect(schema.safeParse(LIFT).success).toBe(true);
    expect(solution(LIFT)).toEqual({ turns: [3] });
    expect(verify(level(LIFT), { turns: [3] })).toEqual({ ok: true });
    expect(verify(level(LIFT), { turns: [2] }).reason).toBe("crystal-dark");
    const two = { ...LIFT, crystals: [...LIFT.crystals, { x: 0, y: 0, z: 0 }] };
    expect(verify(level(two), { turns: [3] }).reason).toBe("crystal-dark");
    expect(solution(two)).toBeNull();
    for (const turns of [[], [3, 0], [7], [-1], ["3"], "3"])
      expect(verify(level(LIFT), { turns }).reason).toBe("invalid-submission");
  });

  it("refuses a broken level, and one that is solved", () => {
    const pillar = LIFT.pillars[0] as BeamData["pillars"][number];
    const withPillar = (p: Partial<typeof pillar>) =>
      levelProblem({ ...LIFT, pillars: [{ ...pillar, ...p }] });
    expect(withPillar({ start: 3 })).toBe("solved-at-start");
    expect(withPillar({ x: 2 })).toBe("same-place");
    expect(withPillar({ turns: [0, 1, 2] })).toBe("bad-turn");
    expect(withPillar({ pieces: "u.x" })).toBe("bad-piece");
    expect(withPillar({ pieces: "...", turns: [0, 0, 0] })).toBe(
      "empty-pillar",
    );
    expect(levelProblem({ ...LIFT, light: { side: "W", at: 3, z: 0 } })).toBe(
      "bad-light",
    );
  });

  it("calls a board plain when the light meets few pillars", () => {
    expect(direct(LIFT)).toBe(true);
  });
});
