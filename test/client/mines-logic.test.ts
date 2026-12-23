import { describe, expect, it } from "vitest";
import e01 from "../../levels/mines/mn-e01.json";
import h01 from "../../levels/mines/mn-h01.json";
import m01 from "../../levels/mines/mn-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FRAMES,
  HAND,
  RULES,
  TEXT,
} from "../../src/client/types/mines/guide-data.ts";
import {
  CLOSED,
  closedCells,
  FLAG,
  flagged,
  type Marks,
  minesLeft,
  nextHint,
  OPEN,
  openAt,
  opening,
  reviewMarks,
  solvedBy,
} from "../../src/client/types/mines/logic.ts";
import { check, minesOf } from "../../src/core/types/mines-sim.ts";
import { proofs } from "../../src/core/types/mines-solve.ts";

type Data = typeof e01.data;

/** Follows hints to the end; the marks there. A hint never opens a mine. */
function byHints(d: Data, from: Marks): Marks {
  let marks = from;
  for (let n = 0; n < 200; n++) {
    const hint = nextHint(d, marks);
    if (!hint) break;
    if (hint.kind === "open") {
      const got = openAt(d, marks, hint.i);
      expect(got.kind).toBe("open");
      if (got.kind === "open") marks = got.marks;
    } else {
      expect(minesOf(d)[hint.i]).toBe(hint.kind === "flag");
      marks = flagged(marks, hint.i);
    }
  }
  return marks;
}

describe("mines hints", () => {
  it.each([e01, m01, h01])("end $id from anywhere, on no mine", (l) => {
    const d = l.data;
    const start = opening(d);
    const mines = minesOf(d);
    const safe = start.findIndex((m, i) => m === CLOSED && !mines[i]);
    const mine = mines.indexOf(true);
    const wrong = flagged(flagged(start, safe), mine);
    expect(nextHint(d, wrong)).toMatchObject({ kind: "unflag", i: safe });
    // After a hit: the opening again, with the flags.
    const again = opening(d, wrong);
    expect(again[safe]).toBe(FLAG);
    for (const from of [start, wrong, again]) {
      const end = byHints(d, from);
      expect(check(d, closedCells(end))).toEqual({ ok: true });
      expect(nextHint(d, end)).toBeNull();
    }
  });
});

describe("mines board", () => {
  const d = e01.data;

  it("opens an empty area but not a flagged cell in it", () => {
    const shut = d.rows
      .join("")
      .split("")
      .map((): typeof CLOSED => CLOSED);
    const got = openAt(d, flagged(shut, 20), 15);
    expect(got.kind === "open" && got.cells[0]).toBe(15);
    expect(got.kind === "open" && got.marks[20]).toBe(FLAG);
    expect(got.kind === "open" && got.marks[0]).toBe(OPEN);
    expect(openAt(d, shut, 2).kind).toBe("mine");
    expect(openAt(d, flagged(shut, 2), 2).kind).toBe("none");
    expect(openAt(d, opening(d), 15).kind).toBe("none");
  });

  it("counts mines less flags and shows a solved board only", () => {
    const start = opening(d);
    expect(minesLeft(d, flagged(start, 2))).toBe(3);
    expect(flagged(start, 15)).toBe(start);
    expect(solvedBy(d, reviewMarks(d, { mines: [2, 4, 12, 24] }))).toBe(true);
    expect(reviewMarks(d, { mines: [2] })).toEqual(start);
    expect(reviewMarks(d, null)).toEqual(start);
  });
});

describe("mines guide data", () => {
  it("opens one mine, flags it, and then opens only proven cells", () => {
    expect(FRAMES.filter((f) => f.hit >= 0).map((f) => f.hit)).toEqual([2]);
    expect(FRAMES.at(-1)?.solved).toBe(true);
    let marks: Marks = opening(DEMO);
    for (const { at, long } of HAND.slice(2)) {
      const known = marks.map((m) => (m === CLOSED ? null : m === FLAG));
      const told = proofs(DEMO, known)?.filter((p) => p.step === 1) ?? [];
      expect(told.some((p) => p.cells.includes(at) && p.mine === !!long)).toBe(
        true,
      );
      const got = openAt(DEMO, marks, at);
      marks = got.kind === "open" ? got.marks : flagged(marks, at);
    }
    expect(solvedBy(DEMO, marks)).toBe(true);
  });

  it("has short text", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
