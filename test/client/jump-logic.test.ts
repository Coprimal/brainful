import { describe, expect, it } from "vitest";
import e01 from "../../levels/jump/ju-e01.json";
import e02 from "../../levels/jump/ju-e02.json";
import h01 from "../../levels/jump/ju-h01.json";
import m01 from "../../levels/jump/ju-m01.json";
import m02 from "../../levels/jump/ju-m02.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  RIGHT,
  RULES,
  TAPS,
  TEXT,
  WRONG,
} from "../../src/client/types/jump/guide-data.ts";
import {
  aimOf,
  type Board,
  isDead,
  leap,
  nextHint,
  reviewMoves,
  walkOf,
  waysFrom,
  whereOf,
} from "../../src/client/types/jump/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/jump.ts";
import { parseBoard } from "../../src/core/types/jump-sim.ts";

const boardOf = (data: unknown): Board => {
  const b = parseBoard(data);
  if (!b) throw new Error("not a board");
  return b;
};

/** Takes hints until the flag is reached, at most `max` of them. */
function hinted(b: Board, start: string, max = 24) {
  let moves = start;
  for (let n = 0; n < max && b.far[whereOf(b, moves)] !== 0; n++)
    moves = nextHint(b, moves).moves;
  return moves;
}

describe("jump hint", () => {
  it.each([e01, e02, m01, m02, h01])("leads $id to the end", (l) => {
    const moves = hinted(boardOf(l.data), "");
    expect(verify(l as unknown as Level, { moves })).toEqual({ ok: true });
  });

  it("goes back from a dead cell, then on to the end", () => {
    const b = boardOf(m01.data);
    const dead = b.far.findIndex(
      (n, i) => n > 0 && isDead(b, i) && waysTo(b, i) !== null,
    );
    const moves = waysTo(b, dead) ?? "";
    const back = nextHint(b, moves);
    expect(back.kind).toBe("back");
    expect(moves.startsWith(back.moves)).toBe(true);
    expect(isDead(b, whereOf(b, back.moves))).toBe(false);
    expect(
      verify(m01 as unknown as Level, { moves: hinted(b, moves) }),
    ).toEqual({ ok: true });
  });
});

/** Some play that ends on cell `to`, or null. */
function waysTo(b: Board, to: number): string | null {
  const seen = new Map([[b.start, ""]]);
  for (const [i, moves] of seen) {
    if (i === to) return moves;
    for (const w of waysFrom(b, i))
      if (!seen.has(w.to)) seen.set(w.to, moves + w.dir);
  }
  return null;
}

describe("jump board", () => {
  it("cuts a play that is too long to hand in", () => {
    // 1 1 1   the start and the cell beside it, to and fro
    const b = boardOf({ rows: ["111", "111", "11*"], start: [0, 0] });
    const long = "RL".repeat(50);
    expect(leap(b, long, "R")).toBe("R");
    expect(leap(b, long.slice(1), "U")).toBeNull();
  });

  it("reads a tap, a swipe and a drag", () => {
    // 2 1 2 ; the piece on the first cell can go right and down, two cells
    const b = boardOf({ rows: ["212", "111", "21*"], start: [0, 0] });
    const p = (x: number, y: number) => ({ x, y });
    const right = { dir: "R", to: 2 };
    expect(aimOf(b, 0, p(2.5, 0.5), p(2.6, 0.5))).toEqual(right); // a tap
    expect(aimOf(b, 0, p(3.1, -0.1), p(3.1, -0.1))).toEqual(right); // the rim
    expect(aimOf(b, 0, p(1.5, 0.5), p(1.5, 0.5))).toBeNull(); // no mark there
    expect(aimOf(b, 0, p(1.5, 1.5), p(1.9, 1.5))).toEqual(right); // a swipe
    // Begun on a marked cell, still a swipe
    expect(aimOf(b, 0, p(2.2, 0.2), p(2.2, 0.8))).toEqual({ dir: "D", to: 6 });
    expect(aimOf(b, 0, p(0.5, 0.5), p(2.5, 0.9))).toEqual(right); // a drag
    expect(aimOf(b, 0, p(0.5, 0.5), p(0.6, 0.5))).toBeNull(); // let go at home
    expect(aimOf(b, 0, p(0.5, 0.5), p(0.1, 0.5))).toEqual({ dir: "L", to: -1 });
  });

  it("shows a review only when verify accepts it", () => {
    const b = boardOf(h01.data);
    const sub = solution(h01.data);
    expect(reviewMoves(b, sub)).toBe(sub?.moves);
    expect(reviewMoves(b, { moves: sub?.moves.slice(1) })).toBe("");
    expect(reviewMoves(b, null)).toBe("");
  });
});

describe("jump guide", () => {
  it("leaps into a dead cell once, then to the flag", () => {
    const b = boardOf(DEMO);
    const [, dead = -1] = walkOf(b, WRONG);
    expect(isDead(b, dead)).toBe(true);
    const right = walkOf(b, RIGHT);
    expect(b.far[whereOf(b, RIGHT)]).toBe(0);
    expect(solution(DEMO)?.moves).toBe(RIGHT);
    expect(TAPS).toEqual([
      `c${dead}`,
      "undo",
      ...right.slice(1).map((i) => `c${i}`),
    ]);
  });

  it("draws true strips and keeps its texts short", () => {
    for (const { text, strip } of RULES) {
      expect(checkText(text)).toEqual([]);
      expect(strip.row[Number(strip.row[0])]).toMatch(/[1-6]/);
    }
    expect(checkText(TEXT)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
  });
});
