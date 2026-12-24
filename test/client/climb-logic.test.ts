import { describe, expect, it } from "vitest";
import e01 from "../../levels/climb/cl-e01.json";
import h01 from "../../levels/climb/cl-h01.json";
import m01 from "../../levels/climb/cl-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DATA,
  MOVES,
  RULES,
  TEXT,
  TURN,
} from "../../src/client/types/climb/guide-data.ts";
import {
  createHints,
  isDead,
  lastRisk,
  stateOf,
} from "../../src/client/types/climb/logic.ts";
import {
  type Board,
  check,
  DIRS,
  levelProblem,
  parseBoard,
  step,
} from "../../src/core/types/climb-sim.ts";

const LEVELS = [
  ["cl-e01", e01],
  ["cl-m01", m01],
  ["cl-h01", h01],
] as const;

/** Presses Hint from `moves` until verify accepts the play. */
function follow(board: Board, moves: string) {
  const hints = createHints(board);
  let now = moves;
  let backs = 0;
  for (let n = 0; n < 60 && !check(board, now).ok; n++) {
    const hint = hints.next(now);
    if (hint.kind === "back") backs++;
    now = hint.moves;
  }
  return { moves: now, backs };
}

/** A play from which the flag can't be reached any more, wandered on. */
function lost(board: Board): string {
  let seed = 5;
  const roll = (n: number) => {
    seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff;
    return (seed >> 8) % n;
  };
  for (let tries = 0; tries < 500; tries++) {
    let moves = "";
    let state = stateOf(board, "");
    for (let n = 0; n < 60 && state.at !== board.flag; n++) {
      const dir = DIRS[roll(4)] ?? "U";
      const r = step(board, state, dir);
      if (!("state" in r)) continue;
      moves += dir;
      state = r.state;
    }
    if (state.at !== board.flag && isDead(board, state)) return moves;
  }
  throw new Error("no lost play");
}

describe("climb hints", () => {
  it.each(LEVELS)("%s: end on the flag from the start", (_id, level) => {
    const board = parseBoard(level.data) as Board;
    const end = follow(board, "");
    expect(check(board, end.moves)).toEqual({ ok: true });
    expect(end.backs).toBe(0);
  });

  it.each(LEVELS)(
    "%s: go back once from a lost play, no further than needed",
    (_id, level) => {
      const board = parseBoard(level.data) as Board;
      const moves = lost(board);
      const back = createHints(board).next(moves);
      expect(back.kind).toBe("back");
      expect(moves.startsWith(back.moves)).toBe(true);
      expect(isDead(board, stateOf(board, back.moves))).toBe(false);
      const one = moves.slice(0, back.moves.length + 1);
      expect(isDead(board, stateOf(board, one))).toBe(true);
      const end = follow(board, moves);
      expect(end.backs).toBe(1);
      expect(check(board, end.moves)).toEqual({ ok: true });
    },
  );
});

describe("climb guide data", () => {
  it("is a legal play that ends on the flag", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(check(BOARD, MOVES)).toEqual({ ok: true });
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, TURN, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});

describe("lastRisk", () => {
  const board = parseBoard(e01.data) as Board;

  it("keeps the losing push in sight while the player walks on", () => {
    const pushed = "UUULDD"; // the crate now lies at the front edge
    expect(isDead(board, stateOf(board, pushed))).toBe(true);
    expect(lastRisk(board, pushed)).toBe(pushed);
    expect(lastRisk(board, `${pushed}RUU`)).toBe(pushed);
  });

  it("counts a way down, and nothing before the first risk", () => {
    expect(lastRisk(board, "UR")).toBe("");
    expect(lastRisk(board, "UULLD")).toBe("UULLD");
  });
});
