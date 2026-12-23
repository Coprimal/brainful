import { describe, expect, it } from "vitest";
import e01 from "../../levels/nonogram/n-e01.json";
import h01 from "../../levels/nonogram/n-h01.json";
import m01 from "../../levels/nonogram/n-m01.json";
import { linePath, lockAxis, paint } from "../../src/client/board/paint.ts";
import { BOARD_MAX, gutterSize } from "../../src/client/board/size.ts";
import {
  act,
  applyHint,
  blank,
  CROSS,
  crossMark,
  EMPTY,
  FILL,
  layoutOf,
  lineStates,
  type Mark,
  nextHint,
  nextMark,
  reviewMarks,
  solutionOf,
  solvedBy,
  submissionOf,
} from "../../src/client/types/nonogram/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/nonogram.ts";
import type { NonogramData } from "../../src/core/types/nonogram-sim.ts";

const LEVELS = [e01, m01, h01] as unknown as Level[];
const dataOf = (l: Level) => l.data as NonogramData;

/** Marks from rows of `#` (filled), `x` (crossed) and `.` (empty). */
const marksOf = (rows: string[]): Mark[] =>
  [...rows.join("")].map((c) => (c === "#" ? FILL : c === "x" ? CROSS : EMPTY));

/** Follows hints until none is left. */
function playHints(d: NonogramData, start: Mark[]): Mark[] {
  let marks = start;
  for (let n = 0; n < 2 * d.w * d.h; n++) {
    const h = nextHint(d, marks);
    if (!h) break;
    marks = applyHint(marks, h);
  }
  return marks;
}

describe("nonogram logic: a tap", () => {
  it("cycles empty, filled, crossed, empty", () => {
    expect(nextMark(EMPTY)).toBe(FILL);
    expect(nextMark(FILL)).toBe(CROSS);
    expect(nextMark(CROSS)).toBe(EMPTY);
  });

  it("changes one cell only, one step of the cycle per tap", () => {
    let marks = marksOf(["..", ".."]);
    marks = act(marks, 2, { x: 1, y: 0 });
    expect(marks).toEqual(marksOf([".#", ".."]));
    marks = act(marks, 2, { x: 1, y: 0 });
    expect(marks).toEqual(marksOf([".x", ".."]));
    marks = act(marks, 2, { x: 1, y: 0 });
    expect(marks).toEqual(marksOf(["..", ".."]));
  });
});

describe("nonogram logic: a right-click or X", () => {
  it("crosses an empty or filled cell and clears a cross", () => {
    expect(crossMark(EMPTY)).toBe(CROSS);
    expect(crossMark(FILL)).toBe(CROSS);
    expect(crossMark(CROSS)).toBe(EMPTY);
    expect(act(marksOf(["#x."]), 3, { x: 0, y: 0 }, crossMark)).toEqual(
      marksOf(["xx."]),
    );
    expect(act(marksOf(["#x."]), 3, { x: 1, y: 0 }, crossMark)).toEqual(
      marksOf(["#.."]),
    );
  });
});

describe("nonogram logic: a drag", () => {
  it("locks to the row or the column on the first other cell", () => {
    const a = { x: 2, y: 2 };
    expect(lockAxis(a, a)).toBeNull();
    expect(lockAxis(a, { x: 3, y: 2 })).toBe("x");
    expect(lockAxis(a, { x: 2, y: 0 })).toBe("y");
    // A diagonal step (ties go to the row), and the longer way wins.
    expect(lockAxis(a, { x: 3, y: 3 })).toBe("x");
    expect(lockAxis(a, { x: 3, y: 4 })).toBe("y");
  });

  it("paints a straight line from the start, projected and kept on the board", () => {
    const a = { x: 1, y: 1 };
    expect(linePath(a, { x: 3, y: 2 }, "x", 4, 4)).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ]);
    expect(linePath(a, { x: 0, y: -5 }, "y", 4, 4)).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 0 },
    ]);
    expect(linePath(a, { x: 9, y: 9 }, null, 4, 4)).toEqual([a]);
  });

  /** A drag along row 0 from `x0` to `x1`, as the view plays it. */
  const drag = (rows: string[], x0: number, x1: number) => {
    const base = marksOf(rows);
    const w = rows[0]?.length ?? 0;
    const from = base[x0] ?? EMPTY;
    const path = linePath({ x: x0, y: 0 }, { x: x1, y: 0 }, "x", w, 1);
    return paint(base, w, path, from, nextMark(from));
  };

  it("from an empty cell fills only the empty cells on its line", () => {
    expect(drag(["..#x.."], 0, 5)).toEqual(marksOf(["###x##"]));
  });

  it("from a filled cell crosses only the filled cells on its line", () => {
    expect(drag(["#.#x##"], 0, 5)).toEqual(marksOf(["x.xxxx"]));
  });

  it("from a cross clears only the crosses on its line", () => {
    expect(drag(["x.#xx#"], 0, 5)).toEqual(marksOf(["..#..#"]));
  });
});

describe("nonogram logic: clues", () => {
  const d: NonogramData = { w: 4, h: 1, rows: [[2]], cols: [[], [1], [1], []] };

  it("dims a line whose filled cells give its clue (crosses are empty)", () => {
    expect(lineStates(d, marksOf([".##."]))[0]).toBe("done");
    expect(lineStates(d, marksOf(["x##x"]))[0]).toBe("done");
    expect(lineStates(d, marksOf([".#.."]))[0]).toBe("open");
    // An empty clue is done from the start.
    expect(lineStates(d, marksOf(["...."]))[0]).toBe("open");
    expect(lineStates(d, marksOf(["...."]))[1]).toBe("done");
  });

  it("marks a line wrong only from the player's own marks", () => {
    expect(lineStates(d, marksOf(["###."]))[0]).toBe("wrong");
    expect(lineStates(d, marksOf(["#.#."]))[0]).toBe("open");
    expect(lineStates(d, marksOf(["#x#x"]))[0]).toBe("wrong");
    expect(lineStates(d, marksOf(["#..."]))[1]).toBe("wrong");
  });
});

describe("nonogram logic: the hint", () => {
  it("fixes a wrong mark before filling anything", () => {
    const d = dataOf(LEVELS[0] as Level);
    const sol = solutionOf(d) ?? [];
    const wrongFill = sol.findIndex((on) => !on);
    const marks = blank(d);
    marks[wrongFill] = FILL;
    expect(nextHint(d, marks)).toEqual({ kind: "clear", i: wrongFill });
    const wrongCross = sol.findIndex((on) => on);
    const crossed = blank(d);
    crossed[wrongCross] = CROSS;
    expect(nextHint(d, crossed)).toEqual({ kind: "uncross", i: wrongCross });
  });

  it("fills a cell line logic forces first", () => {
    // n-e01: the rows and columns with a 4 are full from the start.
    const d = dataOf(LEVELS[0] as Level);
    const h = nextHint(d, blank(d));
    expect(h?.kind).toBe("fill");
    expect(solutionOf(d)?.[h?.i ?? -1]).toBe(true);
  });

  it("solves each shipped level when followed, from blank and from a mess", () => {
    for (const l of LEVELS) {
      const d = dataOf(l);
      const done = playHints(d, blank(d));
      expect(solvedBy(d, done)).toBe(true);
      expect(nextHint(d, done)).toBeNull();
      const mess = blank(d).map(
        (_, i): Mark => (i % 3 === 0 ? FILL : i % 3 === 1 ? CROSS : EMPTY),
      );
      expect(solvedBy(d, playHints(d, mess))).toBe(true);
    }
  });
});

describe("nonogram logic: the submission", () => {
  it("passes core verify on each level's solution, crosses as empty", () => {
    for (const l of LEVELS) {
      const d = dataOf(l);
      const sol = solutionOf(d) ?? [];
      // Every empty cell crossed: the crosses must not reach the grid.
      const marks = sol.map((on): Mark => (on ? FILL : CROSS));
      expect(solvedBy(d, marks)).toBe(true);
      const sub = submissionOf(d, marks);
      expect(sub.grid.join("")).not.toContain("x");
      expect(verify(l, sub)).toEqual({ ok: true });
      expect(reviewMarks(d, sub)).toEqual(sol.map((on) => (on ? FILL : EMPTY)));
    }
  });

  it("shows nothing in review for a submission verify refuses", () => {
    const d = dataOf(LEVELS[0] as Level);
    expect(reviewMarks(d, { grid: ["####"] })).toEqual(blank(d));
    expect(reviewMarks(d, null)).toEqual(blank(d));
  });
});

describe("nonogram logic: the layout", () => {
  it("fits the 15 x 15 board with its clues on a 320 px phone", () => {
    const d = dataOf(LEVELS[2] as Level);
    const { left, top, maxWidth } = layoutOf(d);
    // 320 px less the page's 16 px sides.
    const phone = gutterSize(d.w, d.h, left, top, Math.min(288, maxWidth));
    expect(phone.width).toBeLessThanOrEqual(288);
    expect(phone.cell).toBeGreaterThanOrEqual(14);
    expect(maxWidth).toBeLessThanOrEqual(BOARD_MAX);
  });

  it("keeps every level within the desktop cap", () => {
    for (const l of LEVELS) {
      const d = dataOf(l);
      const { maxWidth, font } = layoutOf(d);
      expect(maxWidth).toBeLessThanOrEqual(BOARD_MAX);
      expect(font).toBeGreaterThan(0.25);
    }
  });
});
