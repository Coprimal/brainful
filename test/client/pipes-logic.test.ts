import { describe, expect, it } from "vitest";
import e01 from "../../levels/pipes/i-e01.json";
import h01 from "../../levels/pipes/i-h01.json";
import m01 from "../../levels/pipes/i-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  LEAKS,
  ROWS,
  RULES,
  SOURCE,
  STATES,
  TEXT,
  wetAfter,
} from "../../src/client/types/pipes/guide-data.ts";
import {
  addTurn,
  boardOf,
  createHints,
  inletOf,
  reviewTurns,
  startOf,
  submissionOf,
  type Turn,
} from "../../src/client/types/pipes/logic.ts";
import {
  type Board,
  beside,
  check,
  flow,
  parseRows,
  sourceOf,
} from "../../src/core/types/pipes-sim.ts";
import { solve, unique } from "../../src/core/types/pipes-solve.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data] as const);

describe("pipes hints", () => {
  it.each(LEVELS)(
    "%s: end solved, from the start and from a wrong state",
    (_id, data) => {
      const start = startOf(data);
      const wrong = start.tiles.reduce<readonly Turn[]>(
        (turns, _, i) => (i % 2 ? addTurn(start, turns, i) : turns),
        [],
      );
      for (const from of [[], wrong]) {
        const hints = createHints(data);
        let turns: readonly Turn[] = from;
        let n = 0;
        for (;;) {
          const turn = hints.next(boardOf(start, turns));
          if (!turn) break;
          // Each hint settles one more tile, so they always come to an end.
          expect(turn.by).toBeGreaterThan(0);
          expect(++n).toBeLessThanOrEqual(start.tiles.length);
          turns = [...turns, turn];
        }
        const { rows } = submissionOf(boardOf(start, turns));
        expect(check(data, rows)).toEqual({ ok: true });
      }
    },
  );
});

describe("pipes review", () => {
  it("turns the level's tiles into the solved ones, else shows the start", () => {
    const start = startOf(e01.data);
    const rows = solve(e01.data);
    const shown = boardOf(start, reviewTurns(e01.data, { rows }));
    expect(submissionOf(shown)).toEqual({ rows });
    expect(reviewTurns(e01.data, { rows: e01.data.rows })).toEqual([]);
    expect(reviewTurns(e01.data, null)).toEqual([]);
  });
});

describe("pipes water", () => {
  it("enters each tile from the one nearer to the source", () => {
    const board = parseRows(solve(h01.data)) as Board;
    const depth = flow(board, sourceOf(h01.data));
    for (const i of board.tiles.keys()) {
      const k = inletOf(board, depth, i);
      if (i === sourceOf(h01.data)) expect(k).toBe(-1);
      else
        expect(depth[beside(board.w, board.h, i, k)]).toBe((depth[i] ?? 0) - 1);
    }
  });
});

describe("pipes guide data", () => {
  it("is a legal play that ends solved, where water never goes back", () => {
    const data = { rows: ROWS, source: SOURCE };
    const last = STATES.at(-1);
    if (!last) throw new Error("no states");
    expect(check(data, submissionOf(last).rows)).toEqual({ ok: true });
    expect(unique(data)).toBe("unique");
    // The scene draws the water as on the solved board: it may come to a tile
    // only once that is in place, and then stays.
    for (const [i, tile] of last.tiles.entries()) {
      const first = wetAfter(i);
      expect(first).toBeGreaterThanOrEqual(0);
      for (const b of STATES.slice(first)) {
        expect(b.tiles[i]).toBe(tile);
        expect(flow(b, sourceOf(data))[i]).not.toBe(-1);
      }
    }
    expect(LEAKS.length).toBeGreaterThan(0);
    for (const l of LEAKS) expect(l.to).toBeLessThan(STATES.length);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
