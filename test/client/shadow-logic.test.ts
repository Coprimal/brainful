import { describe, expect, it } from "vitest";
import easy from "../../levels/shadow/sd-e01.json" with { type: "json" };
import hard from "../../levels/shadow/sd-h01.json" with { type: "json" };
import medium from "../../levels/shadow/sd-m01.json" with { type: "json" };
import pairs from "../../levels/shadow/sd-m02.json" with { type: "json" };
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DATA,
  FRAMES,
  RULES,
  TEXT,
} from "../../src/client/types/shadow/guide-data.ts";
import {
  addTo,
  fromPlan,
  GAP,
  isSolved,
  nextHint,
  onPlan,
  wallsAt,
  withHeight,
} from "../../src/client/types/shadow/logic.ts";
import { HOME_ANGLE, project } from "../../src/core/iso.ts";
import {
  type Board,
  check,
  fullest,
  type Heights,
  levelProblem,
  parseBoard,
  rowsOf,
  startOf,
} from "../../src/core/types/shadow-sim.ts";
import { fewest } from "../../src/core/types/shadow-solve.ts";

const LEVELS = [easy, pairs, medium, hard].map((l) => [l.id, l] as const);

describe("shadow hints", () => {
  it.each(LEVELS)("%s: end in a building verify accepts", (_id, level) => {
    const board = parseBoard(level.data) as Board;
    for (const from of [startOf(board), fullest(board)]) {
      let heights: Heights = from;
      let presses = 0;
      for (
        let hint = nextHint(board, heights);
        hint;
        hint = nextHint(board, heights)
      ) {
        heights = withHeight(heights, hint.cell, hint.h);
        expect(++presses).toBeLessThanOrEqual(heights.length);
      }
      const rows = rowsOf(board, heights);
      expect(check(board, fewest(board), rows)).toEqual({ ok: true });
    }
  });
});

describe("shadow board", () => {
  const n = 4;
  const cells = Array.from({ length: n * n }, (_, i) => i);

  it("has both walls behind every cell, at every turn", () => {
    for (let angle = HOME_ANGLE; angle < HOME_ANGLE + 360; angle += 15) {
      const view = { w: n + 2 * GAP, h: n + 2 * GAP, top: n, angle };
      for (const { point } of wallsAt(n, angle))
        for (const cell of cells) {
          // The wall straight behind a cell, in its column or its row.
          const at = [cell % n, Math.floor(cell / n)].map((v) => GAP + v + 0.5);
          const [x = 0, y = 0] = at;
          const isAcross = point(0, 0)[0] === point(1, 0)[0];
          const i = isAcross ? y - GAP : x - GAP;
          const wall = project(view, ...point(i, 0));
          expect(wall.y).toBeLessThan(project(view, x, y, 0).y);
        }
    }
  });

  it("turns the plan with the board, and back again", () => {
    for (let q = -5; q <= 5; q++) {
      const angle = 90 * q;
      const view = { w: n, h: n, top: n, angle };
      for (const cell of cells) {
        const at = onPlan(n, q, cell);
        expect(fromPlan(n, q, at)).toBe(cell);
        // Seen from the front the plan's left and right are the board's.
        const p = project(
          view,
          (cell % n) + 0.5,
          Math.floor(cell / n) + 0.5,
          0,
        );
        const first = project({ ...view, angle: 0 }, at.x + 0.5, at.y + 0.5, 0);
        expect(p.x).toBeCloseTo(first.x);
        expect(p.y).toBeCloseTo(first.y);
      }
    }
  });

  it("starts a full tower over, and leaves the empty floor alone", () => {
    const board = parseBoard(DATA) as Board;
    const start = startOf(board);
    const taps = [1, 2, 3].reduce<Heights>((h) => addTo(board, h, 0), start);
    expect(taps).toEqual(start);
    expect(addTo(board, start, 2)).toEqual(start);
  });
});

describe("shadow guide data", () => {
  it("is a play that ends solved, only at its end", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(FRAMES.map((f) => isSolved(BOARD, f.heights))).toEqual(
      FRAMES.map((f) => f.solved === true),
    );
    expect(FRAMES.at(-1)?.solved).toBe(true);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
