import { describe, expect, it } from "vitest";
import e01 from "../../levels/mines/mn-e01.json";
import h01 from "../../levels/mines/mn-h01.json";
import m01 from "../../levels/mines/mn-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/mines.ts";
import { levelProblem } from "../../src/core/types/mines-sim.ts";
import { climb } from "../../src/core/types/mines-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;

describe("mines verify", () => {
  it.each([e01, m01, h01])("accepts the solution of $id", (l) => {
    expect(verify(level(l.data), solution(l.data))).toEqual({ ok: true });
  });

  it("refuses a mine missing, one too many, one moved and one twice", () => {
    const mines = solution(e01.data)?.mines ?? [];
    const ok = (list: number[]) => verify(level(e01.data), { mines: list }).ok;
    expect(ok([...mines].reverse())).toBe(true);
    expect(ok(mines.slice(1))).toBe(false);
    expect(ok([...mines, 0])).toBe(false);
    expect(ok([0, ...mines.slice(1)])).toBe(false);
    expect(ok([mines[1] ?? 0, ...mines.slice(1)])).toBe(false);
    expect(verify(level(e01.data), { mines: [-1] }).ok).toBe(false);
  });
});

describe("mines levels", () => {
  it("never need a guess, and climb from one number to a look ahead", () => {
    const all = [e01, m01, h01].map((l) => l.data);
    expect(all.map(unique)).toEqual(["unique", "unique", "unique"]);
    expect(all.map(direct)).toEqual([true, false, false]);
    expect(climb(m01.data).rounds).toEqual([4, 1, 0, 0]);
    expect(climb(h01.data).rounds[2]).toBeGreaterThan(0);
  });

  it("finds a board that ends in a coin toss", () => {
    const rows = [".*..*", "....*", ".....", "....*", "....."];
    expect(unique({ rows, start: 10 })).toBe("multiple");
  });

  it("uses the number of mines when no number tells", () => {
    const rows = ["**...", "*....", "..*..", ".....", "....."];
    const data = { rows, start: 21 };
    expect(unique(data)).toBe("unique");
    expect(climb(data).rounds[3]).toBe(1);
    expect(direct(data)).toBe(false);
  });

  it("refuses bad sizes, counts of mines and starts", () => {
    const { rows } = e01.data;
    const bad = (patch: object) => levelProblem({ ...e01.data, ...patch });
    expect(bad({})).toBeNull();
    expect(levelProblem(null)).toBe("not-an-object");
    expect(bad({ rows: rows.map(() => "..1..") })).toBe("rows");
    expect(bad({ rows: rows.slice(1) })).toBe("size");
    expect(bad({ rows: rows.map(() => ".....") })).toBe("mines");
    expect(bad({ start: 25 })).toBe("start");
    // On a mine, and beside one.
    expect(bad({ start: 10 })).toBe("start-mine");
    expect(bad({ start: 5 })).toBe("start-mine");
    expect(schema.safeParse({ rows, start: 5 }).success).toBe(false);
    const corner = ["**...", "*....", ".....", ".....", "....."];
    expect(bad({ rows: corner, start: 24 })).toBe("open-already");
  });
});
