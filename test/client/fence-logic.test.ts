import { describe, expect, it } from "vitest";
import e01 from "../../levels/fence/f-e01.json";
import h01 from "../../levels/fence/f-h01.json";
import m01 from "../../levels/fence/f-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  RULES,
  STATES,
  TEXT,
} from "../../src/client/types/fence/guide-data.ts";
import {
  blank,
  boardOf,
  CROSS,
  createHints,
  cycled,
  EMPTY,
  follow,
  isSolved,
  LINE,
  type Marks,
  sideAt,
  startStroke,
  submissionOf,
} from "../../src/client/types/fence/logic.ts";
import { check } from "../../src/core/types/fence-sim.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data] as const);

describe("fence hints", () => {
  it.each(LEVELS)(
    "%s: end solved, from the start and from a wrong state",
    (_id, data) => {
      const b = boardOf(data);
      const wrong = b.ends.map((_, e) => [LINE, CROSS, EMPTY][e % 3] ?? EMPTY);
      for (const from of [blank(b), wrong]) {
        const hints = createHints(data);
        let marks: Marks = from;
        for (let n = 0; ; n++) {
          const hint = hints.next(marks);
          if (!hint) break;
          // Each hint settles a side or more, so they always come to an end.
          expect(hint.marks).not.toEqual(marks);
          expect(n).toBeLessThan(b.ends.length);
          marks = hint.marks;
        }
        expect(check(data, submissionOf(b, marks))).toEqual({ ok: true });
      }
    },
  );
});

describe("fence input", () => {
  const b = boardOf({ rows: ["....", "....", "....", "...."] });
  const [top, right, bottom, left] = b.around[0] as [
    number,
    number,
    number,
    number,
  ];

  it("takes the side nearest to a tap, from outside the board too", () => {
    expect(sideAt(b, { x: 0.5, y: 0.2 })).toBe(top);
    expect(sideAt(b, { x: 0.5, y: -0.3 })).toBe(top);
    expect(sideAt(b, { x: 1.1, y: 0.5 })).toBe(right);
    expect(sideAt(b, { x: 4.3, y: 3.5 })).toBe(b.around[15]?.[1]);
  });

  it("draws along the pointer, takes back, and erases over a line", () => {
    const at = { x: 0.1, y: 0.1 };
    let s = startStroke(b, blank(b), at);
    // A fast drag round the corner, one frame each.
    s = follow(b, s, { x: 1, y: 0.1 });
    s = follow(b, s, { x: 1.05, y: 1 });
    expect(s.trail).toEqual([top, right]);
    expect(follow(b, s, { x: 1, y: 0.1 }).marks[right]).toBe(EMPTY);
    s = follow(b, s, { x: 0, y: 1 });
    s = follow(b, s, { x: 0, y: 0 });
    expect(isSolved(b, s.marks)).toBe(true);
    // Over the same line again, from a board that has it.
    const crossed = cycled(cycled(s.marks, b.around[1]?.[0] ?? 0), 1);
    let gone = startStroke(b, crossed, at);
    gone = follow(b, gone, { x: 2, y: 0 });
    expect(gone.marks[top]).toBe(EMPTY);
    expect(gone.marks[1]).toBe(CROSS); // an eraser leaves crosses
    expect(gone.marks[left]).toBe(LINE);
    expect(gone.marks[bottom]).toBe(LINE);
  });

  it("keeps a side the drag went over twice when it steps back", () => {
    let s = startStroke(b, blank(b), { x: 0, y: 0 });
    for (const [x, y] of [
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
      [1, 0],
      [0, 0],
    ])
      s = follow(b, s, { x: x ?? 0, y: y ?? 0 });
    expect(isSolved(b, s.marks)).toBe(true);
  });

  it("never steps off the board", () => {
    const s = startStroke(b, blank(b), { x: 4, y: 4 });
    expect(follow(b, s, { x: 9, y: 4.1 })).toBe(s);
  });
});

describe("fence guide data", () => {
  it("is a legal play that ends solved, not before", () => {
    expect(STATES.map((m) => isSolved(BOARD, m))).toEqual([
      ...STATES.slice(1).map(() => false),
      true,
    ]);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
