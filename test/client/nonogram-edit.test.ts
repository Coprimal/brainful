import { describe, expect, it } from "vitest";
import {
  blank,
  clear,
  type Doc,
  differing,
  invert,
  move,
  read,
  resize,
  setCell,
  toData,
} from "../../src/client/types/nonogram/edit.ts";
import type { Level } from "../../src/core/level.ts";
import { another, schema, verify } from "../../src/core/types/nonogram.ts";

const docOf = (...rows: string[]): Doc => ({
  v: 1,
  w: rows[0]?.length ?? 0,
  h: rows.length,
  rows,
});

describe("a drawn picture", () => {
  it("gives the level it solves", () => {
    const found = toData(docOf("##.#", "...#"));
    if (!("data" in found)) throw new Error("no level");
    const { data, solution } = found;
    expect(data).toEqual({
      w: 4,
      h: 2,
      rows: [[2, 1], [1]],
      cols: [[1], [1], [], [2]],
    });
    expect(schema.safeParse(data).success).toBe(true);
    expect(verify({ data } as Level, solution)).toEqual({ ok: true });
  });

  it("is no level yet when it is empty or full", () => {
    for (const doc of [blank(), invert(blank())]) {
      expect(toData(doc)).toEqual({ problems: [expect.anything()] });
    }
  });
});

describe("a stored picture", () => {
  it("is read back, without what does not belong to it", () => {
    for (const doc of [blank(), docOf("##.#", "...#")]) {
      expect(read({ ...doc, more: 1 })).toStrictEqual(doc);
    }
  });

  it("is refused when it is broken", () => {
    const doc = docOf("#.", ".#");
    const broken = [
      null,
      [doc],
      { ...doc, v: 2 },
      { ...doc, w: "2" },
      { ...doc, h: 3 },
      { ...doc, rows: "#." },
      { ...doc, rows: ["#.", ".#."] },
      { ...doc, rows: ["#.", ".x"] },
      { ...doc, rows: ["#.", 12] },
      docOf("#", "."),
      docOf("#".repeat(16), ".".repeat(16)),
    ];
    for (const raw of broken) expect(read(raw)).toBeNull();
  });
});

describe("an edit", () => {
  const doc = docOf("#..", ".##");

  it("changes only what it says, and never the older document", () => {
    const before = structuredClone(doc);
    expect(setCell(doc, { x: 2, y: 0 }, true)).toEqual(docOf("#.#", ".##"));
    expect(resize(doc, 2, 3)).toEqual(docOf("#.", ".#", ".."));
    expect(invert(doc)).toEqual(docOf(".##", "#.."));
    expect(clear(doc)).toEqual(docOf("...", "..."));
    expect(doc).toEqual(before);
  });

  it("moves the picture around the edge, and back", () => {
    expect(move(doc, 1, 0)).toEqual(docOf(".#.", "#.#"));
    expect(move(doc, 0, -1)).toEqual(docOf(".##", "#.."));
    expect(move(move(doc, 1, 0), -1, 0)).toEqual(doc);
  });

  it("gives the same document back when nothing changes", () => {
    expect(setCell(doc, { x: 0, y: 0 }, true)).toBe(doc);
    expect(resize(doc, 3, 1)).toBe(doc); // 2 is the least
    expect(resize(doc, 2.5, Number.NaN)).toBe(doc);
    const empty = blank();
    expect(clear(empty)).toBe(empty);
  });
});

describe("a second solution", () => {
  it("shows the cells that could be the other way round", () => {
    const doc = docOf("#..", ".#.");
    const found = toData(doc);
    if (!("data" in found)) throw new Error("no level");
    const second = another(found.data, found.solution);
    if (typeof second === "string") throw new Error(second);
    expect(differing(doc, second.submission)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
  });

  it("shows none when there is none for this picture", () => {
    for (const second of [null, 1, {}, { grid: ["##"] }, { grid: [1, 2] }]) {
      expect(differing(docOf("#.", ".#"), second)).toEqual([]);
    }
  });
});
