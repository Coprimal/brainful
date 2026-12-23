import { describe, expect, it } from "vitest";
import e01 from "../../levels/fleet/fl-e01.json";
import e02 from "../../levels/fleet/fl-e02.json";
import h01 from "../../levels/fleet/fl-h01.json";
import m01 from "../../levels/fleet/fl-m01.json";
import m02 from "../../levels/fleet/fl-m02.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  CELLS,
  DEMO,
  RULES,
  TEXT,
  WRONG_AT,
} from "../../src/client/types/fleet/guide-data.ts";
import {
  act,
  applyHint,
  blank,
  clashes,
  EMPTY,
  foundShips,
  type Mark,
  type Marks,
  NUMBER,
  nextHint,
  nextMark,
  numberStates,
  SHIP,
  solvedBy,
  WATER,
  waterMark,
} from "../../src/client/types/fleet/logic.ts";
import type { FleetData } from "../../src/core/types/fleet-sim.ts";
import { settled, unique } from "../../src/core/types/fleet-solve.ts";

const LEVELS = [e01, e02, m01, m02, h01].map(
  (l) => [l.id, l.data as FleetData] as const,
);
/** Made up: a 4 x 4 board with a 2 and a 0. */
const D: FleetData = { rows: ["....", ".2..", "....", "...0"], ships: [2, 1] };
/** Marks from a picture: "#" ship, "~" water, "." empty. */
const marksOf = (d: FleetData, rows: string[]): Mark[] =>
  blank(d).map((m, i) => {
    const c = rows.join("")[i];
    return m === NUMBER ? m : c === "#" ? SHIP : c === "~" ? WATER : EMPTY;
  });

/** Presses Hint from `marks` until it has nothing to say. */
function follow(d: FleetData, marks: Marks): Marks {
  let now = marks;
  for (let i = 0; i < 80; i++) {
    const h = nextHint(d, now);
    if (!h) break;
    now = applyHint(now, h);
  }
  return now;
}

describe("fleet hints", () => {
  it.each(LEVELS)(
    "%s: end solved, from the start and from wrong marks",
    (_id, d) => {
      expect(solvedBy(d, follow(d, blank(d)))).toBe(true);
      for (const wrong of [SHIP, WATER] as const) {
        const all = blank(d).map((m) => (m === EMPTY ? wrong : m));
        expect(solvedBy(d, follow(d, all))).toBe(true);
      }
    },
  );

  it("start with a ship that one number settles", () => {
    // The 1 in the top right corner has one open cell beside it.
    expect(nextHint(e01.data, blank(e01.data))).toEqual({ i: 2, to: SHIP });
  });
});

describe("fleet board", () => {
  it("goes round ship, water and nothing, and leaves numbers alone", () => {
    const round: Mark[] = [EMPTY, SHIP, WATER];
    expect(round.map(nextMark)).toEqual([SHIP, WATER, EMPTY]);
    expect(round.map(waterMark)).toEqual([WATER, WATER, EMPTY]);
    const start = blank(D);
    expect(act(start, 4, { x: 1, y: 1 })).toBe(start);
    expect(act(start, 4, { x: 1, y: 1 }, waterMark)).toBe(start);
  });

  it("tells a number that is full, too full or out of reach", () => {
    const at = (rows: string[]) => {
      const s = numberStates(D, marksOf(D, rows));
      return [s[5], s[15]];
    };
    expect(at(["....", "....", "....", "...."])).toEqual(["open", "open"]);
    expect(at(["##..", "....", "....", "...."])).toEqual(["done", "open"]);
    expect(at(["###.", "....", "....", "...."])[0]).toBe("wrong");
    expect(at(["~~~~", "~.~.", "~~.~", "...."])[0]).toBe("wrong");
    expect(at(["....", "....", "..~~", "..~."])[1]).toBe("done");
    expect(at(["....", "....", "...#", "...."])[1]).toBe("wrong");
  });

  it("marks ships that touch at a corner or are too long", () => {
    const bad = (rows: string[]) => [...clashes(D, marksOf(D, rows))].sort();
    expect(bad(["##..", "....", "#...", "...."])).toEqual([]);
    expect(bad(["..#.", "...#", "....", "...."])).toEqual([2, 7]);
    expect(bad([".###", "....", "....", "...."])).toEqual([1, 2, 3]);
  });

  it("ticks off each ship of the list once", () => {
    const d = { ...D, ships: [2, 1, 1] };
    const found = (rows: string[]) => foundShips(d, marksOf(d, rows));
    expect(found(["#...", "....", "....", "...."])).toEqual([
      false,
      true,
      false,
    ]);
    expect(found(["##..", "....", "#.#.", "...."])).toEqual([true, true, true]);
  });
});

describe("fleet guide data", () => {
  it("tries a ship that only breaks the 0, then solves the board", () => {
    expect(unique(DEMO)).toBe("unique");
    let marks: Marks = blank(DEMO);
    CELLS.forEach(([x, y], k) => {
      // After the wrong one, each ship follows from one number.
      if (k > 1) {
        const known = marks.map((m) => (m === EMPTY ? null : m === SHIP));
        const water = settled(DEMO, known, false).filter((s) => !s.ship);
        for (const s of water) known[s.i] = false;
        expect(settled(DEMO, known, false)).toContainEqual({
          i: y * 4 + x,
          ship: true,
        });
      }
      marks = act(marks, 4, { x, y });
      const red = numberStates(DEMO, marks).flatMap((s, i) =>
        s === "wrong" ? [i] : [],
      );
      expect(red).toEqual(k === 0 ? [WRONG_AT.y * 4 + WRONG_AT.x] : []);
      expect(clashes(DEMO, marks).size).toBe(0);
    });
    expect(solvedBy(DEMO, marks)).toBe(true);
  });

  it("has short text", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
