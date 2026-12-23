import { describe, expect, it } from "vitest";
import e01 from "../../levels/roll/e-e01.json";
import h01 from "../../levels/roll/e-h01.json";
import m01 from "../../levels/roll/e-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  MOVES,
  RULES,
  STATES,
  TEXT,
} from "../../src/client/types/roll/guide-data.ts";
import {
  type Board,
  hintDir,
  roll,
  stateOf,
} from "../../src/client/types/roll/logic.ts";
import {
  check,
  type Dir,
  MAX_MOVES,
  parseBoard,
} from "../../src/core/types/roll-sim.ts";
import { solve } from "../../src/core/types/roll-solve.ts";

const boardOf = (level: { data: unknown }) => parseBoard(level.data) as Board;

/** Presses Hint from `moves` until verify accepts the play. */
function follow(board: Board, moves: string): string {
  let now = moves;
  for (let n = 0; n < 60 && !check(board, now).ok; n++) {
    const state = stateOf(board, now);
    const dir = hintDir(board, state) as Dir;
    now = roll(board, now, state, dir)?.moves ?? now;
  }
  return now;
}

describe("roll hints", () => {
  it.each([
    ["e-e01", e01],
    ["e-m01", m01],
    ["e-h01", h01],
  ])("%s: end solved from any position on the way", (_id, level) => {
    const board = boardOf(level);
    const way = solve(board, stateOf(board, "")) as string;
    for (let n = 0; n < way.length; n++) {
      const end = follow(board, way.slice(0, n));
      expect(check(board, end)).toEqual({ ok: true });
      expect(end).toHaveLength(way.length);
    }
    // From off the way too.
    for (const dir of "UDLR") {
      const off = roll(board, "", stateOf(board, ""), dir as Dir);
      if (off) expect(check(board, follow(board, off.moves)).ok).toBe(true);
    }
  });
});

describe("roll: a very long play", () => {
  it("goes on past the submission's limit, with the same die", () => {
    const board = boardOf(h01);
    let play = { moves: "", state: stateOf(board, "") };
    for (let n = 0; n < MAX_MOVES + 5; n++) {
      const dir = "RULD"[n % 4] as Dir;
      const next = roll(board, play.moves, play.state, dir);
      if (next) play = next;
      expect(play.moves.length).toBeLessThanOrEqual(MAX_MOVES);
      expect(stateOf(board, play.moves)).toEqual(play.state);
    }
    expect(play.moves.length).toBeLessThan(MAX_MOVES);
    expect(check(board, follow(board, play.moves))).toEqual({ ok: true });
  });
});

describe("roll guide data", () => {
  it("is a legal play that ends solved", () => {
    expect(check(BOARD, MOVES)).toEqual({ ok: true });
    expect(STATES).toHaveLength(MOVES.length + 1);
    // No other way as short: every roll of the demo is needed.
    for (const other of ["RRD", "DRR"])
      expect(check(BOARD, other).ok).toBe(false);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
