import { describe, expect, it } from "vitest";
import e01 from "../../levels/latin/q-e01.json";
import h01 from "../../levels/latin/q-h01.json";
import m01 from "../../levels/latin/q-m01.json";
import { EMPTY, type Grid, setCell } from "../../src/client/board/digits.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  FILLS,
  LIT,
  READ,
  SIGNS,
  TEXT,
} from "../../src/client/types/latin/guide-data.ts";
import { clashes, nextHint, room } from "../../src/client/types/latin/logic.ts";
import {
  broken,
  check,
  type LatinData,
} from "../../src/core/types/latin-sim.ts";
import { solve, unique } from "../../src/core/types/latin-solve.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data as LatinData] as const);

/** Presses Hint from `grid` until it has nothing to say. */
function follow(data: LatinData, grid: Grid): Grid {
  let now = grid;
  for (let i = 0; i < 40; i++) {
    const h = nextHint(data, now);
    if (!h) break;
    now = setCell(data, now, h.r, h.c, h.d);
  }
  return now;
}

describe("latin hints", () => {
  it.each(LEVELS)(
    "%s: end solved, from the start and from a wrong state",
    (_id, data) => {
      expect(check(data, follow(data, data.givens))).toEqual({ ok: true });
      // Every empty cell holds a 1.
      const wrong = data.givens.map((r) => r.replaceAll(EMPTY, "1"));
      expect(check(data, follow(data, wrong))).toEqual({ ok: true });
    },
  );

  it.each(LEVELS)(
    "%s: never fill a cell that has no room for its number",
    (_id, data) => {
      let grid: Grid = data.givens;
      for (let h = nextHint(data, grid); h; h = nextHint(data, grid)) {
        expect(room(data, grid, h)).toBeGreaterThan(0);
        grid = setCell(data, grid, h.r, h.c, h.d);
      }
    },
  );
});

describe("latin clashes", () => {
  it("marks both cells of an untrue sign, and a repeat", () => {
    const data = e01.data as LatinData;
    // 4 beside the given 3 of a "<" sign, then a second 3 in the row.
    expect(clashes(data.signs, ["43..", "2..1", "....", ".2.."])).toEqual(
      new Set(["0,0", "0,1"]),
    );
    expect(clashes(data.signs, [".3.3", "2..1", "....", ".2.."])).toEqual(
      new Set(["0,1", "0,3"]),
    );
    expect(clashes(data.signs, solve(data) as Grid).size).toBe(0);
  });
});

describe("latin guide data", () => {
  const data: LatinData = { n: 4, givens: [...BOARD], signs: [...SIGNS] };

  it("is a board with one answer, which the hand writes", () => {
    let grid: Grid = data.givens;
    for (const f of FILLS) grid = setCell(data, grid, f.y, f.x, f.d);
    expect(check(data, grid)).toEqual({ ok: true });
    expect(unique(data)).toBe("unique");
    // The last sign is what decides: without it there are two answers.
    expect(unique({ ...data, signs: SIGNS.slice(0, -1) })).toBe("multiple");
  });

  it("lights every fill once, in order", () => {
    const lit = LIT.flatMap(({ from, to }) =>
      FILLS.map((_, i) => i).filter((i) => i >= from && i <= to),
    );
    expect(lit).toEqual(FILLS.map((_, i) => i));
  });

  it("reads each sign truly, in short text", () => {
    expect(checkText(TEXT)).toEqual([]);
    for (const { row, kind, text } of READ) {
      expect(broken([row], { x: 0, y: 0, side: "r", kind })).toBe(false);
      expect(checkText(text)).toEqual([]);
    }
  });
});
