import { describe, expect, it } from "vitest";
import hard from "../../levels/stroke/o-h01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  FIGURE,
  RULES,
  TEXT,
  WALK,
} from "../../src/client/types/stroke/guide-data.ts";
import {
  dotAt,
  follow,
  isSolved,
  isStuck,
  nextHint,
  pick,
  reviewWalk,
  tailTo,
  tap,
  type Walk,
} from "../../src/client/types/stroke/logic.ts";
import {
  canFinish,
  type Dot,
  levelProblem,
  waysOn,
} from "../../src/core/types/stroke-sim.ts";

const HARD = hard.data as typeof FIGURE;
const dot = (i: number) => FIGURE.dots[i] as Dot;

describe("stroke taps", () => {
  it("picks a start, moves it, draws, and steps back over the last line", () => {
    expect(tap(FIGURE, [], 1)).toEqual([1]);
    // 4 is not joined to 1: the start moves there
    expect(tap(FIGURE, [1], 4)).toEqual([4]);
    expect(tap(FIGURE, [1], 0)).toEqual([1, 0]);
    expect(tap(FIGURE, [1, 0], 1)).toEqual([1]);
    // No line from 0 to 4, once something is drawn
    const walk: Walk = [1, 0];
    expect(tap(FIGURE, walk, 4)).toBe(walk);
    expect(tap(FIGURE, walk, -1)).toBe(walk);
  });

  it("aims at the nearest dot, and at none from afar", () => {
    expect(dotAt(FIGURE, { x: 2.3, y: 0.3 })).toBe(0);
    expect(dotAt(FIGURE, { x: 2, y: 2 })).toBe(-1);
  });
});

describe("stroke drags", () => {
  it("draws at each dot it reaches, also past several in one frame", () => {
    expect(follow(FIGURE, [1], dot(1), { x: 1.8, y: 0.1 })).toEqual([1, 0]);
    // 3 to 1 and on toward the outside
    expect(follow(FIGURE, [4, 3], dot(3), { x: 0, y: 0.5 })).toEqual([4, 3, 1]);
    const walk: Walk = [1];
    expect(follow(FIGURE, walk, dot(1), { x: 1, y: 0.5 })).toBe(walk);
  });

  it("takes a line back when it returns", () => {
    const out = follow(FIGURE, [1], dot(1), dot(2));
    expect(out).toEqual([1, 2]);
    expect(follow(FIGURE, out, dot(2), dot(1))).toEqual([1]);
  });

  it("keeps the live line on the line it follows", () => {
    expect(tailTo(FIGURE, [1], { x: 2, y: 1.2 })).toEqual({ x: 2, y: 1 });
    expect(tailTo(FIGURE, [1], { x: 9, y: 1 })).toEqual(dot(2));
    expect(tailTo(FIGURE, [1], { x: -1, y: 1 })).toBeNull();
    expect(tailTo(FIGURE, [], dot(0))).toBeNull();
  });
});

describe("stroke keys", () => {
  const ARROWS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

  it("reach every dot before the start, and every way on after it", () => {
    for (const d of [FIGURE, HARD]) {
      const seen = new Set([0]);
      for (const at of seen)
        for (const key of ARROWS) seen.add(pick(d, [], at, key));
      expect(seen.size).toBe(d.dots.length);
      for (const at of d.dots.keys()) {
        const found = new Set<number>();
        for (const key of ARROWS) {
          let focus = at;
          for (let n = 0; n < 8; n++) {
            focus = pick(d, [at], focus, key);
            if (focus !== at) found.add(focus);
          }
        }
        expect([...found].sort()).toEqual(waysOn(d, [at]).sort());
      }
    }
  });
});

describe("stroke hints", () => {
  /** Presses Hint until the figure is drawn. */
  const finish = (from: Walk) => {
    let walk = from;
    const kinds: string[] = [];
    while (!isSolved(HARD, walk) && kinds.length < 100) {
      const hint = nextHint(HARD, walk);
      walk = hint.walk;
      kinds.push(hint.kind);
    }
    return { walk, kinds };
  };

  it("lead from an empty board to the end, one line at a time", () => {
    const { walk, kinds } = finish([]);
    expect(isSolved(HARD, walk)).toBe(true);
    expect(kinds).toEqual(HARD.lines.map(() => "line"));
  });

  it("go back once from a wrong turn, and replace a wrong start", () => {
    const good = finish([]).walk.slice(0, 6);
    // The first step that spoils it, then any play until it is stuck
    let bad = good;
    for (;;) {
      const ways = waysOn(HARD, bad);
      const to = ways.find((n) => !canFinish(HARD, [...bad, n])) ?? ways[0];
      if (to === undefined) break;
      bad = [...bad, to];
    }
    expect(isStuck(HARD, bad)).toBe(true);
    const { walk, kinds } = finish(bad);
    expect(isSolved(HARD, walk)).toBe(true);
    expect(kinds.filter((k) => k !== "line")).toEqual(["back"]);
    expect(kinds[0]).toBe("back");

    // A corner has an even number of lines: nothing drawn from it can end well
    const fresh = nextHint(HARD, [0, 1]);
    expect(fresh.kind).toBe("start");
    expect(fresh.walk).toHaveLength(2);
    expect(isSolved(HARD, finish([0, 1]).walk)).toBe(true);
  });
});

describe("stroke review", () => {
  it("shows only a walk that draws the figure", () => {
    expect(reviewWalk(FIGURE, { walk: WALK })).toEqual(WALK);
    for (const s of [null, "x", { walk: [1, 0] }, { walk: "102" }])
      expect(reviewWalk(FIGURE, s)).toEqual([]);
  });
});

describe("stroke guide data", () => {
  it("is a legal play that ends solved, and small figures as told", () => {
    expect(levelProblem(FIGURE)).toBeNull();
    expect(isSolved(FIGURE, WALK)).toBe(true);
    const [often, back] = RULES;
    for (const r of RULES) expect(levelProblem(r.figure)).toBeNull();
    expect(often && isSolved(often.figure, often.walk)).toBe(true);
    expect(back && isStuck(back.figure, back.walk)).toBe(true);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
