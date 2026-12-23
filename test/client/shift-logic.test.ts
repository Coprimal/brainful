import { describe, expect, it } from "vitest";
import e02 from "../../levels/shift/sh-e02.json";
import h01 from "../../levels/shift/sh-h01.json";
import m02 from "../../levels/shift/sh-m02.json";
import {
  fits,
  fold,
  isSolved,
  movesOf,
  nextHint,
  reviewTurns,
  snap,
  stateAfter,
  type Turn,
} from "../../src/client/board/turns.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  HAND,
  KEYS,
  RULES,
  TEXT,
  WAY,
} from "../../src/client/types/shift/guide-data.ts";
import { boardOf } from "../../src/client/types/shift/logic.ts";
import type { Level } from "../../src/core/level.ts";
import type { Board } from "../../src/core/picture.ts";
import { solution, verify } from "../../src/core/types/shift.ts";
import { after as pushed } from "../../src/core/types/shift-sim.ts";

const wander = (b: Board, n: number): Turn[] =>
  Array.from({ length: n }, (_, k) => ({
    on: `${k % 2 ? "r" : "c"}${(k * 7) % b.n}`,
    by: k % 3 ? 1 : -1,
  }));

describe("shift drag", () => {
  it("lets go on whole cells, a short drag on the next one", () => {
    expect([0.1, 0.4, -0.4, 1.2, 1.6, -2.7].map(snap)).toEqual([
      0, 1, -1, 1, 2, -3,
    ]);
  });

  it("counts a long drag as the pushes it takes the short way", () => {
    expect([1, 2, 3, 4, -2].map((k) => fold(3, k))).toEqual([1, -1, 0, 1, 1]);
    expect([1, 2, 3, 4, -3].map((k) => fold(4, k))).toEqual([1, 2, -1, 0, 1]);
    const b = boardOf(m02.data);
    const by = (k: number) => stateAfter(b, [{ on: "r3", by: k }]);
    expect(by(fold(4, 3))).toBe(by(3));
    expect(movesOf([{ on: "c1", by: -2 }])).toEqual(["c1-", "c1-"]);
  });

  it("shows a review only when verify accepts it", () => {
    const b = boardOf(h01.data);
    const sub = solution(h01.data);
    expect(movesOf(reviewTurns(b, sub))).toEqual(sub?.moves);
    expect(reviewTurns(b, { moves: sub?.moves.slice(1) })).toEqual([]);
    expect(reviewTurns(b, { moves: [...(sub?.moves ?? []), "x"] })).toEqual([]);
    expect(reviewTurns(b, null)).toEqual([]);
  });
});

describe("shift hint", () => {
  it.each([e02, m02, h01])("leads $id to the goal from anywhere", (l) => {
    const b = boardOf(l.data);
    for (const n of [0, 7, 25]) {
      let turns: readonly Turn[] = wander(b, n);
      for (let k = 0; k < 10 && !isSolved(b, turns); k++)
        turns = nextHint(b, turns).turns;
      expect(verify(l as unknown as Level, { moves: movesOf(turns) })).toEqual({
        ok: true,
      });
    }
  });

  it("goes back to the start when the pushes run out", () => {
    const b = boardOf(h01.data);
    const many = wander(b, 300);
    expect(fits(many)).toBe(true);
    expect(fits([...many, { on: "r0", by: 1 }])).toBe(false);
    expect(nextHint(b, many)).toEqual({ turns: [], kind: "back" });
  });
});

describe("shift guide", () => {
  it("drags the shortest way to its goal, the hand on the line it moves", () => {
    const b = boardOf(DEMO);
    expect(isSolved(b, WAY)).toBe(true);
    expect(solution(DEMO)?.moves).toHaveLength(WAY.length);
    WAY.forEach(({ on, by }, k) => {
      const [from, to] = [HAND[2 * k] ?? [], HAND[2 * k + 1] ?? []];
      const [along, across] = on[0] === "r" ? [0, 1] : [1, 0];
      expect(from[across]).toBe(Number(on[1]));
      expect(to[across]).toBe(Number(on[1]));
      expect((to[along] ?? 0) - (from[along] ?? 0)).toBe(by);
    });
  });

  it("draws a true strip and keeps its texts short", () => {
    for (const { text, from, to } of RULES) {
      expect(checkText(text)).toEqual([]);
      if (to) expect(pushed(3, `${from}aaabbb`, "r0+").slice(0, 3)).toBe(to);
    }
    expect(checkText(TEXT)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
  });
});
