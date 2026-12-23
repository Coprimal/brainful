import { describe, expect, it } from "vitest";
import e01 from "../../levels/hanoi/hn-e01.json";
import h01 from "../../levels/hanoi/hn-h01.json";
import m02 from "../../levels/hanoi/hn-m02.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  KINDS,
  RULES,
  SCENE,
  TAPS,
  TEXT,
  TRIES,
} from "../../src/client/types/hanoi/guide-data.ts";
import {
  AIR,
  COL,
  canMove,
  DISC,
  type HanoiData,
  heightOf,
  isSolved,
  MAX_MOVES,
  type Move,
  nextHint,
  pegAt,
  placeOf,
  reviewMoves,
  stateAfter,
  widthOf,
} from "../../src/client/types/hanoi/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/hanoi.ts";
import { waysOn } from "../../src/core/types/hanoi-sim.ts";

/** `n` moves from the start, taken in turn from those on offer. */
function wander(d: HanoiData, n: number): Move[] {
  const moves: Move[] = [];
  for (let k = 0; k < n; k++) {
    const ways = waysOn(stateAfter(d.start, moves));
    moves.push(...ways.slice((k * 5) % ways.length).slice(0, 1));
  }
  return moves;
}

describe("hanoi board", () => {
  it("stacks the discs on their pegs, and hangs a lifted one clear", () => {
    // The two smallest and the largest on the left, the third on the right.
    const s = "0020";
    const [a, b, c, e] = [0, 1, 2, 3].map((k) => placeOf(s, k));
    expect((e?.y ?? 0) - (b?.y ?? 0)).toBeCloseTo(DISC);
    expect((b?.y ?? 0) - (a?.y ?? 0)).toBeCloseTo(DISC);
    expect(c?.y).toBe(e?.y);
    expect(c?.x).toBe(2.5 * COL);
    const full = placeOf("000000", 0).y - DISC / 2;
    expect(AIR + DISC / 2).toBeLessThan(full);
    expect(widthOf(5, 6)).toBeLessThan(COL);
  });

  it("takes the whole column of a peg, also a little outside", () => {
    expect(pegAt({ x: 0.1, y: 0.1 }, 3)).toBe(0);
    expect(pegAt({ x: COL + 0.1, y: heightOf(3) }, 3)).toBe(1);
    expect(pegAt({ x: 9, y: 1 }, 3)).toBe(2);
    expect(pegAt({ x: 1, y: heightOf(3) + 2 }, 3)).toBeNull();
  });

  it("shows a review only when verify accepts it", () => {
    const sub = solution(h01.data);
    expect(reviewMoves(h01.data, sub)).toEqual(sub?.moves);
    expect(reviewMoves(h01.data, { moves: sub?.moves.slice(1) })).toEqual([]);
    expect(reviewMoves(h01.data, { moves: [[0, 2], null] })).toEqual([]);
    expect(reviewMoves(h01.data, null)).toEqual([]);
  });
});

describe("hanoi hint", () => {
  it.each([e01, m02, h01])("leads $id to the goal from anywhere", (l) => {
    for (const n of [0, 7, 40]) {
      let moves: readonly Move[] = wander(l.data, n);
      for (let k = 0; k < 40 && !isSolved(l.data, moves); k++)
        moves = nextHint(l.data, moves).moves;
      expect(verify(l as unknown as Level, { moves })).toEqual({ ok: true });
    }
  });

  it("goes back to the start when the moves run out", () => {
    expect(nextHint(h01.data, wander(h01.data, MAX_MOVES))).toEqual({
      moves: [],
      kind: "back",
    });
  });
});

describe("hanoi guide", () => {
  it("plays a legal way to its goal, with one wrong try", () => {
    expect(SCENE.end).toBe(DEMO.goal);
    expect(SCENE.bad).toHaveLength(1);
    // As on the board: one tap where there is one place, two where are two.
    let s = DEMO.start;
    const right: Move[] = [];
    for (const { m, by } of TRIES) {
      if (by === "drag") {
        expect(canMove(s, m)).toBe(false);
        continue;
      }
      const ways = waysOn(s).filter(([from]) => from === m[0]);
      expect(ways).toHaveLength(by === "tap" ? 1 : 2);
      right.push(m);
      s = stateAfter(s, [m]);
    }
    expect(isSolved(DEMO, right)).toBe(true);
    expect(KINDS).toHaveLength(TAPS.length);
    // Every disc ends where the goal has it, and gets its tick.
    SCENE.legs.forEach((legs, k) => {
      const from = placeOf(DEMO.start, k);
      const to = placeOf(DEMO.goal, k);
      const sum = (f: "dx" | "dy") => legs.reduce((n, leg) => n + leg[f], 0);
      expect(from.x + sum("dx")).toBeCloseTo(to.x);
      expect(from.y + sum("dy")).toBeCloseTo(to.y);
    });
    expect(SCENE.ticks.map((q) => q.disc)).toEqual([1, 0]);
  });

  it("draws true strips and keeps its texts short", () => {
    for (const { text, strip } of RULES) {
      expect(checkText(text)).toEqual([]);
      const { s, up, look } = strip;
      if (up === undefined) continue;
      expect(canMove(s, [Number(s[up]), 1])).toBe(look !== "bad");
    }
    expect(checkText(TEXT)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
  });
});
