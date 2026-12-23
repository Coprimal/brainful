import { describe, expect, it } from "vitest";
import e02 from "../../levels/swap/sw-e02.json";
import h01 from "../../levels/swap/sw-h01.json";
import m02 from "../../levels/swap/sw-m02.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  RULES,
  TEXT,
  TICKS,
  WAY,
} from "../../src/client/types/swap/guide-data.ts";
import {
  type Board,
  boardOf,
  gameOf,
  isSolved,
  nextHint,
  reviewMoves,
  type Step,
  stateAfter,
  waysOn,
} from "../../src/client/types/swap/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/swap.ts";
import { MAX_MOVES } from "../../src/core/types/swap-sim.ts";

const pairs = (moves: readonly Step[]) => moves.map((m) => [m.from, m.to]);

function hinted(b: Board, start: readonly Step[]) {
  let moves = start;
  for (let n = 0; n < 40 && !isSolved(b, moves); n++)
    moves = nextHint(b, moves).moves;
  return moves;
}

/** `n` moves from the start, taken in turn from those on offer. */
function wander(b: Board, n: number): Step[] {
  let moves: Step[] = [];
  for (let k = 0; k < n; k++) {
    const ways = waysOn(b, stateAfter(b, moves));
    moves = [...moves, ...ways.slice((k * 5) % ways.length).slice(0, 1)];
  }
  return moves;
}

describe("swap board", () => {
  it("follows each piece from cell to cell", () => {
    const b = boardOf(e02.data);
    const game = gameOf(b);
    expect(game.pieces([]).map((p) => p.at)).toEqual([1, 3, 5, 7]);
    expect(game.pieces([{ from: 1, to: 4 }])[0]).toEqual({ id: 1, at: 4 });
    expect(game.ways([]).map((m) => m.to)).toEqual([4, 4, 4, 4]);
  });

  it("shows a review only when verify accepts it", () => {
    const b = boardOf(h01.data);
    const sub = solution(h01.data);
    expect(pairs(reviewMoves(b, sub))).toEqual(sub?.moves);
    expect(reviewMoves(b, { moves: sub?.moves.slice(1) })).toEqual([]);
    expect(reviewMoves(b, { moves: [[0, 2], null] })).toEqual([]);
    expect(reviewMoves(b, null)).toEqual([]);
  });
});

describe("swap hint", () => {
  it.each([e02, m02, h01])("leads $id to the goal from anywhere", (l) => {
    const b = boardOf(l.data);
    for (const n of [0, 7, 25]) {
      const moves = hinted(b, wander(b, n));
      expect(verify(l as unknown as Level, { moves: pairs(moves) })).toEqual({
        ok: true,
      });
    }
  });

  it("goes back to the start when the moves run out", () => {
    const b = boardOf(h01.data);
    const many = wander(b, MAX_MOVES);
    expect(nextHint(b, many)).toEqual({ moves: [], kind: "back" });
    expect(gameOf(b).ways(many)).toEqual([]);
  });
});

describe("swap guide", () => {
  it("plays a legal way to its goal", () => {
    const b = boardOf(DEMO);
    expect(isSolved(b, WAY)).toBe(true);
    // One way each, so that a tap is a move, as in the game.
    WAY.forEach((m, k) => {
      const ways = waysOn(b, stateAfter(b, WAY.slice(0, k)));
      expect(ways.filter((q) => q.from === m.from)).toHaveLength(1);
    });
  });

  it("ticks what stands as in the goal, after each tap", () => {
    const b = boardOf(DEMO);
    WAY.forEach((_, k) => {
      const s = stateAfter(b, WAY.slice(0, k + 1));
      const right = [...s].flatMap((c, i) =>
        c !== "." && c === b.goal[i] ? i : [],
      );
      const ticks = TICKS.filter((q) => q.k <= k).map((q) => q.at);
      expect(ticks.sort()).toEqual(right);
    });
  });

  it("draws true strips and keeps its texts short", () => {
    for (const { text, strip } of RULES) {
      expect(checkText(text)).toEqual([]);
      if (!strip.to) continue;
      const b = boardOf({ rows: [strip.from], goal: [strip.to] });
      expect(
        isSolved(
          b,
          waysOn(b, b.start).filter(
            (m) => m.from === 0 || strip.from[0] === ".",
          ),
        ),
      ).toBe(true);
    }
    expect(checkText(TEXT)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
  });
});
