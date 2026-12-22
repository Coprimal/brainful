import { describe, expect, it } from "vitest";
import e01 from "../../levels/link/x-e01.json";
import h01 from "../../levels/link/x-h01.json";
import m01 from "../../levels/link/x-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  CELLS,
  DEMO,
  KEYS,
  PAIR_OF,
  RULES,
  STARTS,
  TEXT,
} from "../../src/client/types/link/guide-data.ts";
import {
  cellsLeft,
  extend,
  grab,
  type Held,
  type Lines,
  nextHint,
  noLines,
  pathsOf,
  place,
  release,
  reviewLines,
} from "../../src/client/types/link/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/link.ts";
import {
  type Cell,
  check,
  type LinkData,
} from "../../src/core/types/link-sim.ts";

const LEVELS = [e01, m01, h01];

/** Draws through the cells, as a finger would. */
function draw(d: LinkData, lines: Lines, [from, ...to]: Cell[]): Lines {
  let held = grab(d, lines, from as Cell) as Held;
  for (const c of to) held = extend(d, held, c);
  return release(lines, held);
}

// 1 . . 1
// 2 . . .
// 2 . . .
// . . . .
const D: LinkData = {
  w: 4,
  h: 4,
  pairs: [
    { a: { x: 0, y: 0 }, b: { x: 3, y: 0 } },
    { a: { x: 0, y: 1 }, b: { x: 0, y: 2 } },
  ],
};
const TOP: Cell[] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [3, 0],
];

describe("link board", () => {
  it("hints lead to a board verify accepts, from any point", () => {
    for (const { data } of LEVELS) {
      const right = solution(data)?.paths ?? [];
      const wrong = noLines(data).map((_, i): Cell[] => {
        // The first dot's other way out, when it has one.
        const { a } = data.pairs[i] as LinkData["pairs"][0];
        const [, on] = right[i] as Cell[];
        const held = { i, line: [[a.x, a.y] as Cell] };
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as Cell[]) {
          const c: Cell = [a.x + dx, a.y + dy];
          const next = extend(data, held, c);
          if (next !== held && String(c) !== String(on)) return next.line;
        }
        return [];
      });
      const reversed = right.map((line) => [...line].reverse().slice(0, 2));
      for (const start of [noLines(data), wrong, reversed]) {
        let lines: Lines = start;
        let presses = 0;
        for (let h = nextHint(data, lines); h; h = nextHint(data, lines)) {
          lines = h.lines;
          expect(++presses).toBeLessThanOrEqual(2 * data.pairs.length);
        }
        const level = { data } as unknown as Level;
        const paths = pathsOf(data, lines);
        expect(verify(level, { paths }).ok).toBe(true);
      }
    }
  });

  it("draws from either dot, and hands in from the first", () => {
    const back = [...TOP].reverse();
    const lines = draw(D, noLines(D), back);
    expect(lines[0]).toEqual(back);
    expect(pathsOf(D, lines)[0]).toEqual(TOP);
  });

  it("goes round a corner when the finger does, never onto another dot", () => {
    expect(
      draw(D, noLines(D), [
        [0, 0],
        [1, 1],
      ])[0],
    ).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    expect(
      draw(D, noLines(D), [
        [0, 0],
        [0, 1],
      ])[0],
    ).toEqual([]);
  });

  it("cuts a line it runs over, and gives it back when taken back", () => {
    const base = draw(D, noLines(D), TOP);
    let held = grab(D, base, [0, 1]) as Held;
    for (const c of [
      [1, 1],
      [2, 1],
      [2, 0],
    ] as Cell[])
      held = extend(D, held, c);
    expect(place(base, held)[0]).toEqual(TOP.slice(0, 2));
    held = extend(D, held, [2, 1]);
    expect(place(base, held)[0]).toEqual(TOP);
  });

  it("stops at the other dot, and shrinks back along itself", () => {
    const held = { i: 0, line: TOP };
    expect(extend(D, held, [3, 1])).toBe(held);
    expect(extend(D, held, [1, 0]).line).toEqual(TOP.slice(0, 2));
  });

  it("cuts a line back to a tapped cell, and starts over from its far dot", () => {
    const lines = draw(D, noLines(D), TOP);
    expect(draw(D, lines, [[1, 0]])[0]).toEqual(TOP.slice(0, 2));
    expect(draw(D, lines, [[3, 0]])[0]).toEqual(TOP);
    expect(draw(D, lines, [[0, 0]])[0]).toEqual([]);
    expect(
      draw(D, lines, [
        [3, 0],
        [3, 1],
      ])[0],
    ).toEqual([
      [3, 0],
      [3, 1],
    ]);
  });

  it("leaves a line begun at one dot alone when the other is tapped", () => {
    const lines = draw(D, noLines(D), TOP.slice(0, 3));
    expect(draw(D, lines, [[3, 0]])).toBe(lines);
  });

  it("reviews accepted lines only", () => {
    const right = solution(m01.data);
    expect(reviewLines(m01.data, right)).toEqual(right?.paths);
    expect(cellsLeft(m01.data, reviewLines(m01.data, null))).toBe(25);
  });
});

describe("link guide", () => {
  it("plays the demo by the game's rules to the end", () => {
    let lines = noLines(DEMO.d);
    for (const [k, start] of [0, ...STARTS].entries())
      lines = draw(DEMO.d, lines, CELLS.slice(start, STARTS[k]));
    expect(check(DEMO.d, lines)).toEqual({ ok: true });
    expect(PAIR_OF).toHaveLength(9);
  });

  it("shows what is left over on the wrong strip only", () => {
    const left = RULES.map((r) =>
      r.strips.map(({ d, lines }) => cellsLeft(d, lines)),
    );
    expect(left).toEqual([[0], [4, 0]]);
    for (const { strips } of RULES)
      for (const { d, lines } of strips)
        expect(check(d, lines).reason).toBe(
          cellsLeft(d, lines) ? "empty" : undefined,
        );
  });

  it("keeps every text short", () => {
    for (const text of [
      TEXT,
      ...RULES.map((r) => r.text),
      ...KEYS.map((k) => k.text),
    ])
      expect(checkText(text)).toEqual([]);
  });
});
