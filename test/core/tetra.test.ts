import { describe, expect, it } from "vitest";
import e01 from "../../levels/tetra/te-e01.json";
import h01 from "../../levels/tetra/te-h01.json";
import h02 from "../../levels/tetra/te-h02.json";
import m01 from "../../levels/tetra/te-m01.json";
import { maker } from "../../scripts/generators/tetra.ts";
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
} from "../../src/core/types/tetra.ts";
import { PYRAMID, startOf, wayHome } from "../../src/core/types/tetra-sim.ts";

const LEVELS = [e01, m01, h01, h02];
const NAMES = [...PYRAMID.turns.keys()] as Turn[];

const level = (...mix: string[]) => ({ data: { mix } }) as unknown as Level;
const play = (s: string, turns: readonly string[]) =>
  turns.reduce((q, m) => turned(PYRAMID, q, m), s);

/** The same numbers in every run. */
function dice(seed: number) {
  let s = seed;
  return (below: number) => {
    s = (s * 48271) % 2147483647;
    return s % below;
  };
}

describe("tetra verify", () => {
  it("accepts the shortest way, and an end where it stands differently", () => {
    const l = level("0r+", "2b-", "1t+");
    expect(solution(l.data)?.moves).toHaveLength(3);
    expect(verify(l, solution(l.data))).toEqual({ ok: true });
    // The lowest layer forward does what the rest does backward.
    for (const m of ["0r-", "0b+"])
      expect(verify(level("0r+"), { moves: [m] })).toEqual({ ok: true });
  });

  it("refuses what is no turn, and a pyramid that is not done", () => {
    const l = level("0r+");
    const reason = (...moves: unknown[]) => verify(l, { moves }).reason;
    expect(reason()).toBe("not-solved");
    expect(reason("0r+")).toBe("not-solved");
    expect(reason("0r-", "0t+")).toBe("not-solved");
    expect(reason("4r-")).toBe("invalid-submission");
    expect(reason(0)).toBe("invalid-submission");
    expect(verify(l, { moves: Array(2001).fill("0r+") }).reason).toBe(
      "invalid-submission",
    );
  });

  it("refuses bad mixes", () => {
    const ok = (mix: unknown) => schema.safeParse({ mix }).success;
    expect(ok(["0r+"])).toBe(true);
    expect(ok([])).toBe(false);
    expect(ok(["0x+"])).toBe(false);
    expect(ok(["0r+", "0r-"])).toBe(false);
    expect(ok(["0r+", "0b+"])).toBe(false); // the whole pyramid turned
    expect(ok(Array(16).fill("0r+"))).toBe(false);
  });

  it("is easy up to three turns, one of them a row at most", () => {
    expect(LEVELS.map(({ data }) => direct(data))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(direct(level("3b+").data)).toBe(true);
    expect(direct(level("3b+", "0t+").data)).toBe(true);
    expect(direct(level("3b+", "0t+", "1t-").data)).toBe(true);
    expect(direct(level("3b+", "0r+").data)).toBe(false);
    expect(direct(level("3b+", "0t+", "1t-", "2t-").data)).toBe(false);
  });
});

describe("tetra turns", () => {
  it("come back, and keep every color", () => {
    const sorted = (s: string) => [...s].sort().join("");
    for (const m of NAMES) {
      const once = turned(PYRAMID, PYRAMID.solved, m);
      expect(sorted(once)).toBe(sorted(PYRAMID.solved));
      expect(isSolved(PYRAMID, once)).toBe(false);
      expect(turned(PYRAMID, once, backOf(m))).toBe(PYRAMID.solved);
      expect(play(once, [m, m])).toBe(PYRAMID.solved);
    }
  });

  // As counted for the plan, by another program.
  it("of rows reach as many pyramids as they should", () => {
    // The whole pyramid turned: 12 ways for it to lie.
    const lies = new Set([PYRAMID.solved]);
    for (const s of lies)
      for (const corner of [0, 1])
        lies.add(play(s, [`${corner}r+`, `${corner}b+`]));
    expect(lies.size).toBe(12);
    const seen = new Set(lies);
    let edge = [...lies];
    const counts = [1, 8, 48, 288, 1728, 9896];
    const found = counts.map((_, far) => {
      if (far > 0) {
        const next: string[] = [];
        for (const s of edge)
          for (const m of NAMES) {
            if (m[1] === "t") continue;
            const q = turned(PYRAMID, s, m);
            if (!seen.has(q)) next.push(q);
            seen.add(q);
          }
        edge = next;
      }
      return edge.length / 12;
    });
    expect(found).toEqual(counts);
  });
});

describe("tetra boards", () => {
  const { same, pool } = maker();

  it("are few up to three turns away", () => {
    let mixes: string[][] = [[]];
    const met = new Set([same({ mix: [] })]);
    const counts = [1, 2, 3].map(() => {
      const next = new Map<string, string[]>();
      for (const mix of mixes)
        for (const turn of NAMES) {
          const name = same({ mix: [...mix, turn] });
          if (!met.has(name)) next.set(name, [...mix, turn]);
        }
      for (const name of next.keys()) met.add(name);
      mixes = [...next.values()];
      return mixes.length;
    });
    expect(counts).toEqual([4, 15, 76]);
  });

  it("are the same when the pyramid stands differently or has other colors", () => {
    const board = same({ mix: ["0r+", "1t+"] });
    expect(same({ mix: ["1r+", "0t+"] })).toBe(board);
    expect(same({ mix: ["0r+", "0t+"] })).not.toBe(board);
  });

  it("give 35 easy and 60 medium levels", () => {
    expect(pool?.()).toEqual({ "easy boards": 35, "medium boards": 60 });
  });
});

describe("tetra way home", () => {
  it("solves it however mixed", () => {
    const roll = dice(5);
    for (let i = 0; i < 200; i++) {
      const mix = Array.from({ length: 60 }, () => NAMES[roll(24)] ?? "");
      const s = play(PYRAMID.solved, mix);
      const way = wayHome(s);
      expect(way.length).toBeLessThanOrEqual(15);
      expect(isSolved(PYRAMID, play(s, way))).toBe(true);
    }
  });

  it("is as long as the mix in every level", () => {
    for (const { data } of LEVELS)
      expect(wayHome(startOf(data))).toHaveLength(data.mix.length);
  });
});
