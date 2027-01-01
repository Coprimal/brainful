import { describe, expect, it } from "vitest";
import e01 from "../../levels/faces/fc-e01.json";
import h01 from "../../levels/faces/fc-h01.json";
import h02 from "../../levels/faces/fc-h02.json";
import m01 from "../../levels/faces/fc-m01.json";
import { maker } from "../../scripts/generators/faces.ts";
import { quarterTurn } from "../../src/core/iso.ts";
import {
  backOf,
  isSolved,
  type Turn,
  after as turned,
} from "../../src/core/layers.ts";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/faces.ts";
import {
  type Cube,
  cubeOf,
  startOf,
  wayHome,
} from "../../src/core/types/faces-sim.ts";

const LEVELS = [e01, m01, h01, h02];

const level = (size: number, ...mix: string[]) =>
  ({ data: { size, mix } }) as unknown as Level;
const play = (cube: Cube, s: string, turns: readonly string[]) =>
  turns.reduce((q, m) => turned(cube, q, m), s);
const namesOf = (cube: Cube) => [...cube.turns.keys()] as Turn[];

/** The same numbers in every run. */
function dice(seed: number) {
  let s = seed;
  return (below: number) => {
    s = (s * 48271) % 2147483647;
    return s % below;
  };
}
const mixOf = (cube: Cube, roll: (n: number) => number, length: number) =>
  Array.from({ length }, () => namesOf(cube)[roll(cube.turns.size)] ?? "");

describe("faces verify", () => {
  it("accepts the shortest way, and an end where the cube lies differently", () => {
    const l = level(3, "x2+", "z1-", "y0+", "z2+");
    expect(solution(l.data)?.moves).toHaveLength(4);
    expect(verify(l, solution(l.data))).toEqual({ ok: true });
    const other = { moves: ["z2-", "y0-", "z1+", "x0+", "x1+"] };
    expect(verify(l, other)).toEqual({ ok: true });
  });

  it("refuses what is no turn, and a cube that is not done", () => {
    const l = level(2, "z1+");
    const reason = (...moves: unknown[]) => verify(l, { moves }).reason;
    expect(reason("z1-")).toBeUndefined();
    expect(reason("z0+")).toBeUndefined(); // the same but for how it lies
    expect(reason()).toBe("not-solved");
    expect(reason("z1+")).toBe("not-solved");
    expect(reason("z2-", "z1-")).toBe("not-a-move"); // a layer of 3x3x3 only
    expect(reason("w1-")).toBe("invalid-submission");
    expect(reason(0)).toBe("invalid-submission");
    expect(verify(l, { moves: Array(2001).fill("z1+") }).reason).toBe(
      "invalid-submission",
    );
  });

  it("refuses bad mixes", () => {
    const ok = (size: unknown, mix: unknown) =>
      schema.safeParse({ size, mix }).success;
    expect(ok(2, ["z1+"])).toBe(true);
    expect(ok(4, ["z1+"])).toBe(false);
    expect(ok(2, ["z2+"])).toBe(false);
    expect(ok(2, [])).toBe(false);
    expect(ok(2, ["z1+", "z1-"])).toBe(false);
    expect(ok(2, ["z0+", "z1+"])).toBe(false); // the whole cube turned
    expect(ok(3, Array(9).fill("z1+"))).toBe(false);
  });

  it("is easy when one turn is left, or two about one axis", () => {
    expect(LEVELS.map(({ data }) => direct(data))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(direct(level(2, "z1+").data)).toBe(true);
    expect(direct(level(2, "z1+", "z1+").data)).toBe(true);
    expect(direct(level(3, "z0+", "z1-").data)).toBe(true);
    expect(direct(level(2, "z1+", "x1+").data)).toBe(false);
    expect(direct(level(3, "z0+", "x1-").data)).toBe(false);
  });
});

describe("faces turns", () => {
  it.each([2, 3])("come back, and keep every color, size %i", (size) => {
    const cube = cubeOf(size);
    const sorted = (s: string) => [...s].sort().join("");
    for (const m of namesOf(cube)) {
      const once = turned(cube, cube.solved, m);
      expect(sorted(once)).toBe(sorted(cube.solved));
      expect(isSolved(cube, once)).toBe(false);
      expect(turned(cube, once, backOf(m))).toBe(cube.solved);
      expect(play(cube, once, [m, m, m])).toBe(cube.solved);
    }
  });

  it.each([2, 3])(
    "go clockwise as seen from the highest layer, size %i",
    (size) => {
      const cube = cubeOf(size);
      const c = (size - 1) / 2;
      for (const [axis, i, j] of [
        [0, 1, 2],
        [1, 2, 0],
        [2, 0, 1],
      ] as const) {
        const from = cube.turns.get(`${"xyz"[axis]}${size - 1}+`) ?? [];
        const find = (u: number, v: number) =>
          cube.places.findIndex(
            (p) =>
              p.axis === axis && p.way === 1 && p.at[i] === u && p.at[j] === v,
          );
        const to = quarterTurn({ x: size - 1, y: 0 }, { x: c, y: c }, 1);
        expect(from[find(to.x, to.y)]).toBe(find(size - 1, 0));
      }
    },
  );

  // As counted for the plan, and well known for the small cube.
  it.each([
    [2, [1, 6, 27, 120, 534, 2256]],
    [3, [1, 18, 243, 3240]],
  ] as const)("reach as many cubes as they should, size %i", (size, counts) => {
    const cube = cubeOf(size);
    const lies = new Set([cube.solved]);
    for (const s of lies)
      for (const axis of "xyz") {
        const layers = Array.from({ length: size }, (_, l) => `${axis}${l}+`);
        lies.add(play(cube, s, layers));
      }
    expect(lies.size).toBe(24);
    const seen = new Set(lies);
    let edge = [...lies];
    const found = counts.map((_, far) => {
      if (far > 0) {
        const next: string[] = [];
        for (const s of edge)
          for (const m of cube.turns.keys()) {
            const q = turned(cube, s, m);
            if (!seen.has(q)) next.push(q);
            seen.add(q);
          }
        edge = next;
      }
      return edge.length / 24;
    });
    expect(found).toEqual(counts);
  });
});

describe("faces boards", () => {
  const { same, pool } = maker();
  /** The cubes so many turns away at least, however they lie and are colored. */
  const boardsOf = (size: number, far: number) => {
    const turns = namesOf(cubeOf(size));
    let mixes: string[][] = [[]];
    const met = new Set([same({ size, mix: [] })]);
    for (let n = 1; n <= far; n++) {
      const next = new Map<string, string[]>();
      for (const mix of mixes)
        for (const turn of turns) {
          const more = [...mix, turn];
          const name = same({ size, mix: more });
          if (!met.has(name)) next.set(name, more);
        }
      for (const name of next.keys()) met.add(name);
      mixes = [...next.values()];
    }
    return mixes;
  };

  it.each([
    [2, 2, 5, 12],
    [3, 3, 15, 144],
  ])("are few up to three turns away, size %i", (size, one, two, three) => {
    expect([1, 2, 3].map((far) => boardsOf(size, far).length)).toEqual([
      one,
      two,
      three,
    ]);
  });

  it("are the same when the cube lies differently or has other colors", () => {
    // Mixed the same way from the other end of the axis.
    const board = same({ size: 3, mix: ["x0+", "y1+"] });
    expect(same({ size: 3, mix: ["x2-", "y1+"] })).toBe(board);
    expect(same({ size: 3, mix: ["y0+", "z1+"] })).toBe(board);
    expect(same({ size: 3, mix: ["x1+", "y0+"] })).not.toBe(board);
  });

  it("give 12 easy and 57 medium levels", () => {
    expect(pool?.()).toEqual({
      "easy boards": 12,
      "medium boards": 57,
      "of them 3x3x3 with three turns": 32,
    });
  });
});

describe("faces way home", () => {
  it("solves 200 mixes of the large cube, middle turns too", () => {
    const cube = cubeOf(3);
    const roll = dice(7);
    for (let i = 0; i < 200; i++) {
      const mix = mixOf(cube, roll, 5);
      const s = play(cube, cube.solved, mix);
      const way = wayHome(cube, s) ?? [];
      expect(way.length).toBeLessThanOrEqual(mix.length);
      expect(isSolved(cube, play(cube, s, way))).toBe(true);
    }
  });

  it("solves the small cube however mixed", () => {
    const cube = cubeOf(2);
    const roll = dice(11);
    for (let i = 0; i < 20; i++) {
      const s = play(cube, cube.solved, mixOf(cube, roll, 60));
      const way = wayHome(cube, s) ?? [];
      expect(way.length).toBeLessThanOrEqual(14);
      expect(isSolved(cube, play(cube, s, way))).toBe(true);
    }
  });

  it("gives up on a large cube too far away", () => {
    const cube = cubeOf(3);
    const s = play(cube, cube.solved, mixOf(cube, dice(3), 40));
    expect(wayHome(cube, s)).toBeNull();
  });

  it("is as long as the mix in every level", () => {
    for (const { data } of LEVELS)
      expect(wayHome(cubeOf(data.size), startOf(data))).toHaveLength(
        data.mix.length,
      );
  });
});
