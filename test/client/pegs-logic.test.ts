import { describe, expect, it } from "vitest";
import e01 from "../../levels/pegs/pg-e01.json";
import h01 from "../../levels/pegs/pg-h01.json";
import m01 from "../../levels/pegs/pg-m01.json";
import m02 from "../../levels/pegs/pg-m02.json";
import { step, wayBy } from "../../src/client/board/moves.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  RIGHT,
  RULES,
  TEXT,
  WRONG,
} from "../../src/client/types/pegs/guide-data.ts";
import {
  type Board,
  boardOf,
  isDead,
  isLost,
  isSolved,
  type Jump,
  movesOf,
  nextHint,
  pegsAfter,
  piecesOf,
  reviewJumps,
  waysFrom,
  waysOn,
} from "../../src/client/types/pegs/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/pegs.ts";

const MEDIUM = boardOf(m01.data);

const find = (b: Board, from: number, to: number): Jump => {
  const j = b.jumps.find((q) => q.from === from && q.to === to);
  if (!j) throw new Error(`no jump ${from} to ${to}`);
  return j;
};

/** Takes hints until the board is solved, at most `max` of them. */
function hinted(b: Board, start: readonly Jump[], max = 24) {
  let jumps = start;
  for (let n = 0; n < max && !isSolved(b, jumps); n++)
    jumps = nextHint(b, jumps).moves;
  return jumps;
}

describe("pegs board", () => {
  it("follows each peg from hole to hole", () => {
    const jumps = [find(MEDIUM, 11, 21)];
    const start = piecesOf(MEDIUM, []).map((p) => p.id);
    expect(start).toEqual([11, 16, 18, 22]);
    expect(piecesOf(MEDIUM, jumps)).toEqual([
      { id: 11, at: 21 },
      { id: 18, at: 18 },
      { id: 22, at: 22 },
    ]);
  });

  it("moves over places with no board, and jumps by arrow", () => {
    const b = boardOf({ rows: ["o#o", "o..", "..."] });
    expect(step(b, 0, "ArrowRight")).toBe(2);
    expect(step(b, 0, "ArrowLeft")).toBe(0);
    expect(wayBy(b, waysFrom(b, b.pegs, 0), "ArrowDown")).toEqual({
      from: 0,
      over: 3,
      to: 6,
    });
    expect(wayBy(b, waysFrom(b, b.pegs, 0), "ArrowRight")).toBeUndefined();
    expect(waysFrom(b, b.pegs, 2)).toEqual([]);
  });

  it("finds a lost position at once", () => {
    expect(isDead(MEDIUM, [])).toBe(false);
    expect(isDead(MEDIUM, [find(MEDIUM, 16, 6)])).toBe(true);
    expect(isDead(MEDIUM, [find(MEDIUM, 11, 21)])).toBe(false);
  });

  it("tells it on a hard board only when no jump is left", () => {
    const b = boardOf(h01.data);
    let jumps = [find(b, 45, 31)];
    expect(isDead(b, jumps)).toBe(true);
    expect(isLost(b, jumps, false)).toBe(true);
    expect(isLost(b, jumps, true)).toBe(false);
    for (let w = waysOn(b, pegsAfter(b, jumps)); w.length > 0; ) {
      jumps = [...jumps, ...w.slice(0, 1)];
      w = waysOn(b, pegsAfter(b, jumps));
    }
    expect(isLost(b, jumps, true)).toBe(true);
    expect(isLost(b, hinted(b, []), true)).toBe(false);
  });

  it("shows a review only when verify accepts it", () => {
    const sub = solution(h01.data);
    const b = boardOf(h01.data);
    expect(movesOf(reviewJumps(b, sub))).toEqual(sub?.moves);
    expect(reviewJumps(b, { moves: sub?.moves.slice(1) })).toEqual([]);
    expect(reviewJumps(b, { moves: [[0, 2], null] })).toEqual([]);
    expect(reviewJumps(b, null)).toEqual([]);
  });
});

describe("pegs hint", () => {
  it.each([e01, m01, m02, h01])("leads $id to the end", (l) => {
    const b = boardOf(l.data);
    const jumps = hinted(b, []);
    expect(verify(l as unknown as Level, { moves: movesOf(jumps) })).toEqual({
      ok: true,
    });
  });

  it("goes back from a lost position, then on to the end", () => {
    const b = boardOf(h01.data);
    // The first jump on offer, until the board is lost.
    let jumps: Jump[] = [];
    while (!isDead(b, jumps))
      jumps = [...jumps, ...waysOn(b, pegsAfter(b, jumps)).slice(0, 1)];
    const back = nextHint(b, jumps);
    expect(back.kind).toBe("back");
    expect(back.moves.length).toBeLessThan(jumps.length);
    expect(isDead(b, back.moves)).toBe(false);
    expect(
      verify(h01 as unknown as Level, { moves: movesOf(hinted(b, jumps)) }),
    ).toEqual({ ok: true });
  });
});

describe("pegs guide", () => {
  it("plays one wrong jump, then leaves a single peg", () => {
    const b = boardOf(DEMO);
    expect(find(b, WRONG.from, WRONG.to)).toEqual(WRONG);
    expect(isDead(b, [WRONG])).toBe(true);
    expect(isSolved(b, RIGHT)).toBe(true);
    // One way each, so that a tap is a jump, as in the game.
    expect(waysFrom(b, b.pegs, WRONG.from)).toHaveLength(1);
    RIGHT.forEach((j, k) => {
      expect(waysFrom(b, pegsAfter(b, RIGHT.slice(0, k)), j.from)).toEqual([j]);
    });
  });

  it("draws true strips and keeps its texts short", () => {
    for (const { text, strip } of RULES) {
      expect(checkText(text)).toEqual([]);
      const b = boardOf(strip.d);
      if (strip.next)
        expect(
          waysOn(b, b.pegs).map((j) => pegsAfter({ ...b }, [j])),
        ).toContainEqual(boardOf(strip.next).pegs);
      if (strip.picked !== undefined)
        expect(waysFrom(b, b.pegs, strip.picked)).toHaveLength(4);
    }
    expect(checkText(TEXT)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
  });
});
