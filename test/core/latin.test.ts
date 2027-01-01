import { describe, expect, it } from "vitest";
import e01 from "../../levels/latin/q-e01.json";
import m01 from "../../levels/latin/q-m01.json";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, unique, verify } from "../../src/core/types/latin.ts";
import {
  check,
  type LatinData,
  levelProblem,
  type Sign,
} from "../../src/core/types/latin-sim.ts";
import { solve } from "../../src/core/types/latin-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const BLANK = ["....", "....", "....", "...."];
const VALID = ["1234", "2143", "3412", "4321"];
const DATA: LatinData = {
  n: 4,
  givens: ["1...", ...VALID.slice(1)],
  signs: [{ x: 0, y: 0, side: "r", kind: "<" }],
};

/** Every 4 x 4 Latin square, one row at a time. */
function squares(): string[][] {
  const rows: string[] = [];
  const spell = (s: string) => {
    if (s.length === 4) rows.push(s);
    else for (const d of "1234") if (!s.includes(d)) spell(s + d);
  };
  spell("");
  let out: string[][] = [[]];
  for (let r = 0; r < 4; r++)
    out = out.flatMap((g) =>
      rows
        .filter((row) => g.every((up) => [...up].every((d, c) => d !== row[c])))
        .map((row) => [...g, row]),
    );
  return out;
}

describe("latin verify", () => {
  it("accepts a solved grid", () => {
    expect(verify(level(DATA), { grid: VALID })).toEqual({ ok: true });
  });

  it("rejects a Latin square that breaks one sign, either way round", () => {
    const flip = (s: Sign): LatinData => ({ ...DATA, signs: [s] });
    for (const s of [
      { x: 1, y: 0, side: "r", kind: ">" }, // 2 > 3
      { x: 1, y: 0, side: "d", kind: "<" }, // 2 over 1
    ] as Sign[])
      expect(verify(level(flip(s)), { grid: VALID }).reason).toBe("sign");
  });

  it("rejects a repeat, a changed given and an unfinished grid", () => {
    const reason = (row: string) =>
      verify(level(DATA), { grid: [row, ...VALID.slice(1)] }).reason;
    expect(reason("1224")).toBe("row");
    expect(reason("1324")).toBe("col");
    expect(reason("2134")).toBe("givens-changed");
    expect(reason("123.")).toBe("not-full");
    expect(reason("1235")).toBe("not-full");
  });
});

describe("latin levels", () => {
  it("refuses bad sizes, signs and boards", () => {
    const bad = (patch: object) => levelProblem({ ...DATA, ...patch });
    expect(levelProblem(DATA)).toBeUndefined();
    expect(levelProblem(null)).toBeDefined();
    expect(bad({ n: 7 })).toMatch(/n must/);
    expect(bad({ n: 5 })).toMatch(/givens/);
    expect(bad({ givens: ["5...", ...BLANK.slice(1)] })).toMatch(/givens/);
    expect(bad({ givens: ["11..", ...BLANK.slice(1)] })).toMatch(/row/);
    expect(bad({ givens: ["21..", ...BLANK.slice(1)] })).toMatch(/sign/);
    expect(bad({ givens: VALID })).toMatch(/full/);
    expect(bad({ signs: [{ x: 3, y: 0, side: "r", kind: ">" }] })).toMatch(
      /off/,
    );
    expect(bad({ signs: [DATA.signs[0], DATA.signs[0]] })).toMatch(/two/);
    expect(bad({ signs: [null] })).toBeDefined();
    expect(schema.safeParse({ ...DATA, extra: 1 }).success).toBe(false);
  });

  it("counts what trying every square counts", () => {
    const every = squares();
    expect(every).toHaveLength(576);
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const seen = new Set<string>();
    for (let k = 0; k < 400; k++) {
      const goal = every[rand(every.length)] as string[];
      const keep = rand(5);
      const givens = goal.map((row) =>
        [...row].map((d) => (rand(16) < keep ? d : ".")).join(""),
      );
      const signs: Sign[] = [];
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++)
          for (const side of ["r", "d"] as const) {
            if ((side === "r" ? x : y) === 3 || rand(3) > 0) continue;
            // Now and then a sign the goal does not keep.
            const there = side === "r" ? goal[y]?.[x + 1] : goal[y + 1]?.[x];
            const more = (goal[y]?.[x] ?? "") > (there ?? "");
            const kind = more !== (rand(40) === 0) ? ">" : "<";
            signs.push({ x, y, side, kind });
          }
      const data = { n: 4, givens, signs };
      if (levelProblem(data)) continue;
      const count = every.filter((g) => check(data, g).ok).length;
      const want = count > 1 ? "multiple" : count === 1 ? "unique" : "none";
      expect(unique(data), JSON.stringify(data)).toBe(want);
      const grid = solve(data);
      expect(grid !== null && check(data, grid).ok).toBe(count > 0);
      seen.add(want);
    }
    expect([...seen].sort()).toEqual(["multiple", "none", "unique"]);
  });
});

describe("latin direct", () => {
  it("is direct when cells with one number left fill the board", () => {
    expect(direct(e01.data)).toBe(true);
    // One solution, but it takes trying a number.
    expect(unique(m01.data)).toBe("unique");
    expect(direct(m01.data)).toBe(false);
    expect(direct({ n: 4, givens: Array(4).fill("...."), signs: [] })).toBe(
      false,
    );
  });
});
