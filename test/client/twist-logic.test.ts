import { describe, expect, it } from "vitest";
import e02 from "../../levels/twist/tw-e02.json";
import h01 from "../../levels/twist/tw-h01.json";
import m02 from "../../levels/twist/tw-m02.json";
import {
  isSolved,
  movesOf,
  nextHint,
  type Turn,
} from "../../src/client/board/turns.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  PULL,
  RULES,
  TEXT,
  WAY,
} from "../../src/client/types/twist/guide-data.ts";
import {
  blockAt,
  blocksOf,
  boardOf,
  dotOf,
  grab,
  isTap,
  pull,
  type Spin,
  spin,
} from "../../src/client/types/twist/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/twist.ts";
import { after as turned } from "../../src/core/types/twist-sim.ts";

const DOT = { x: 1, y: 1 };
/** A drag round the dot, through angles in degrees, 0.8 of a cell away. */
const round = (...degrees: number[]) =>
  degrees.reduce<Spin>(
    (s, d) =>
      spin(s, DOT, {
        x: 1 + 0.8 * Math.cos((d * Math.PI) / 180),
        y: 1 + 0.8 * Math.sin((d * Math.PI) / 180),
      }),
    { by: 0, last: null },
  ).by;

describe("twist drag", () => {
  it("turns the block of the nearest dot", () => {
    expect(blockAt(3, { x: 0.1, y: 2.9 })).toBe("10");
    expect(blockAt(3, { x: 1.6, y: 1.4 })).toBe("01");
    expect(blockAt(4, { x: 4.3, y: -0.2 })).toBe("02");
    for (const n of [3, 4])
      for (const b of blocksOf(n)) expect(blockAt(n, dotOf(b))).toBe(b);
  });

  it("follows the finger round the dot, over the seam of the circle too", () => {
    expect(round(-135, -90, -45)).toBeCloseTo(1);
    expect(round(-45, -135)).toBeCloseTo(-1);
    expect(round(135, 175, -170, -135)).toBeCloseTo(1);
    expect(round(0, 100, 200, 300, 400)).toBeCloseTo(400 / 90);
  });

  it("has no direction right on the dot", () => {
    const s = spin({ by: 0.5, last: 1 }, DOT, { x: 1.1, y: 1 });
    expect(s).toEqual({ by: 0.5, last: null });
    expect(spin(s, DOT, { x: 1, y: 2 }).by).toBe(0.5);
  });
});

describe("twist tap", () => {
  const press = (...path: [number, number][]) => {
    const [first, ...rest] = path.map(([x, y]) => ({ x, y }));
    return rest.reduce(pull, grab(3, first ?? DOT));
  };

  it("is still a tap when the finger trembles over the lines at a dot", () => {
    for (const p of [
      press([1, 1]),
      press([1, 1], [0.98, 1]),
      press([1.01, 1], [0.99, 0.98], [1.02, 1.01]),
      press([1.01, 1.4], [0.96, 1.4]),
      press([1, 1], [1.2, 1.1]),
    ])
      expect(isTap(p)).toBe(true);
  });

  it("is no tap once it went round the dot or away from it", () => {
    expect(press([1, 0.4], [1.3, 0.5]).held).toBe(true);
    expect(isTap(press([1, 0.4], [1.3, 0.5]))).toBe(false);
    expect(isTap(press([1, 1.3], [1, 1.9]))).toBe(false);
  });
});

describe("twist hint", () => {
  it.each([e02, m02, h01])("leads $id to the goal from anywhere", (l) => {
    const b = boardOf(l.data);
    const all = blocksOf(b.n);
    for (const n of [0, 7, 25]) {
      let turns: readonly Turn[] = Array.from({ length: n }, (_, k) => ({
        on: all[(k * 7) % all.length] ?? "00",
        by: k % 3 ? 1 : -1,
      }));
      for (let k = 0; k < 20 && !isSolved(b, turns); k++)
        turns = nextHint(b, turns).turns;
      expect(verify(l as unknown as Level, { moves: movesOf(turns) })).toEqual({
        ok: true,
      });
    }
  });
});

describe("twist guide", () => {
  it("plays the shortest way to its goal, the drag round its dot", () => {
    expect(isSolved(boardOf(DEMO), WAY)).toBe(true);
    expect(solution(DEMO)?.moves).toHaveLength(WAY.length);
    const [from, to] = PULL.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
    const dot = dotOf(WAY[1].on);
    if (!from || !to) throw new Error("no drag");
    const s = spin({ by: 0, last: null }, dot, from);
    expect(spin(s, dot, to).by).toBeCloseTo(WAY[1].by);
  });

  it("draws a true strip and keeps its texts short", () => {
    for (const { text, from, to } of RULES) {
      expect(checkText(text)).toEqual([]);
      if (to) expect(turned(2, from, "00+")).toBe(to);
    }
    expect(checkText(TEXT)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
  });
});
