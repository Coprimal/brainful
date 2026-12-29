import { describe, expect, it } from "vitest";
import e01 from "../../levels/ink/ik-e01.json";
import h01 from "../../levels/ink/ik-h01.json";
import m01 from "../../levels/ink/ik-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DEMO,
  IDEA,
  REACH_AGES,
  reachOf,
  rulesOf,
  SHOTS,
  TEXT,
} from "../../src/client/types/ink/guide-data.ts";
import {
  change,
  chosenAfter,
  inkOf,
  nextHint,
  nextOpen,
  paperOf,
  placed,
  reviewSetup,
  type Setup,
  spotOf,
  startOf,
  submissionOf,
  undo,
  whyNot,
  without,
} from "../../src/client/types/ink/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/ink.ts";
import type { Paper } from "../../src/core/types/ink-sim.ts";
import { plainOrder } from "../../src/core/types/ink-solve.ts";

const LEVELS = [
  ["ik-e01", e01],
  ["ik-m01", m01],
  ["ik-h01", h01],
] as const;
type Json = (typeof LEVELS)[number][1];

/** The older drop comes first on the line, whatever the level says. */
const PAPER = paperOf({ rows: ["ooo.", "o.oo"], ages: [1, 2] }) as Paper;

const isWon = (level: Json, paper: Paper, setup: Setup) =>
  verify(level as Parameters<typeof verify>[0], submissionOf(paper, setup)).ok;

describe("the ink board", () => {
  it.each(LEVELS)(
    "%s: hints win from anywhere, a drop at a time",
    (_id, level) => {
      const paper = paperOf(level.data) as Paper;
      const order = plainOrder(paper)?.drops ?? [];
      const right = reviewSetup(paper, solution(level.data));
      const clean = paper.cells.flatMap((c, cell) => (c === "." ? [cell] : []));
      const starts: Setup[] = [
        startOf(paper).setup,
        // Each on a right cell, but of another drop: none can go home at once.
        [...right].reverse(),
        [...right.slice(1), right[0] as number],
        // One right, one on the cell of another, one missing.
        right.map((cell, k) => (k === 0 ? cell : k === 1 ? null : cell)),
        right.map((_, k) => (k === 0 ? (right.at(-1) as number) : null)),
        // All on clean paper.
        right.map((_, k) => clean[k] as number),
      ];
      for (const start of starts) {
        let setup = start;
        let count = 0;
        while (!isWon(level, paper, setup)) {
          const hint = nextHint(paper, setup, order);
          const next = hint?.setup ?? setup;
          expect(next.filter((cell, k) => cell !== setup[k])).toHaveLength(1);
          const drops = next.filter((cell) => cell !== null);
          expect(new Set(drops).size).toBe(drops.length);
          setup = next;
          expect(++count).toBeLessThanOrEqual(2 * right.length);
        }
        expect(nextHint(paper, setup, order)).toBeNull();
      }
    },
  );

  it("lets a drop fall anywhere but on walls and other drops", () => {
    const paper = paperOf({ rows: ["oo#."], ages: [1, 1] }) as Paper;
    const setup: Setup = [0, null];
    expect(
      [0, 1, 2, 3, 4].map((cell) => whyNot(paper, setup, 1, cell)),
    ).toEqual(["taken", null, "wall", null, "wall"]);
    expect(placed(paper, setup, 1, 0)).toBe(setup);
    expect(placed(paper, setup, 0, 3)).toEqual([3, null]);
  });

  it("undoes setups, and chooses the drop to place next", () => {
    const start = startOf(PAPER);
    const one = change(start, [0, null]);
    const two = change(one, [0, 7]);
    expect(change(two, [0, 7])).toBe(two);
    expect(undo(two)).toEqual(one);
    expect(undo(undo(two))).toEqual(start);
    expect(undo(start)).toBe(start);

    const next = (before: Setup, after: Setup, chosen: number) =>
      chosenAfter(PAPER, before, after, chosen);
    expect(next(start.setup, one.setup, 0)).toBe(1);
    expect(next(one.setup, two.setup, 1)).toBe(-1);
    expect(next(two.setup, without(two.setup, 0), -1)).toBe(0);
    // Moving another drop leaves the choice.
    expect(next(one.setup, [1, null], 1)).toBe(1);
    // By a digit: only a drop of that age.
    expect(
      [1, 2, 3].map((age) => nextOpen(PAPER, start.setup, 0, age)),
    ).toEqual([1, 0, -1]);
  });

  it("shows the ink of each day, and none before a drop fell", () => {
    expect(PAPER.ages).toEqual([2, 1]);
    const setup: Setup = [0, 7];
    const on = (k: number, ago: number) =>
      spotOf(PAPER, setup, k, ago).sort((a, b) => a - b);
    expect([0, 1, 2].map((ago) => on(0, ago))).toEqual([
      [0, 1, 2, 4, 5],
      [0, 1, 4],
      [0],
    ]);
    expect([0, 1, 2].map((ago) => on(1, ago))).toEqual([[3, 6, 7], [7], []]);
    expect(spotOf(PAPER, [0, null], 1, 0)).toEqual([]);
  });

  it("tells what is spilled and what is missing", () => {
    const paper = paperOf({ rows: ["oo.o"], ages: [1] }) as Paper;
    const now = (setup: Setup, ago = 0) => {
      const { spill, missing } = inkOf(paper, setup, ago);
      return { spill, missing };
    };
    expect(now([null])).toEqual({ spill: [], missing: [0, 1, 3] });
    expect(now([1])).toEqual({ spill: [2], missing: [3] });
    expect(now([1], 1)).toEqual({ spill: [], missing: [0, 3] });
    expect(now([2])).toEqual({ spill: [2], missing: [0] });
  });

  it("reads a saved play whatever its order", () => {
    const setup: Setup = [0, 7];
    const saved = submissionOf(PAPER, setup);
    expect(saved).toEqual({
      drops: [
        [0, 0, 2],
        [3, 1, 1],
      ],
    });
    expect(reviewSetup(PAPER, saved)).toEqual(setup);
    expect(reviewSetup(PAPER, { drops: saved.drops.reverse() })).toEqual(setup);
    expect(reviewSetup(PAPER, null)).toEqual([null, null]);
  });
});

describe("ink guide data", () => {
  it("is a legal play that wins, after one drop on a wrong cell", () => {
    // Each press does what it does on the board.
    for (const [n, { tap, setup, chosen, isDown }] of SHOTS.entries()) {
      if (!isDown) continue;
      const next = SHOTS[n + 1];
      if ("pick" in tap) {
        expect(setup[tap.pick]).toBeNull();
        expect(next).toMatchObject({ setup, chosen: tap.pick });
        continue;
      }
      const there = setup.indexOf(tap.cell);
      if (there < 0) expect(whyNot(BOARD, setup, chosen, tap.cell)).toBeNull();
      expect(next?.setup).toEqual(
        there < 0
          ? placed(BOARD, setup, chosen, tap.cell)
          : without(setup, there),
      );
    }
    const last = SHOTS.at(-1);
    const submission = submissionOf(BOARD, last?.setup ?? []);
    expect(verify({ ...e01, data: DEMO } as Level, submission).ok).toBe(true);
    expect(SHOTS.filter((f) => f.solved)).toEqual([last]);
    const wrong = SHOTS.filter((f) => inkOf(BOARD, f.setup).spill.length > 0);
    expect(new Set(wrong.map((f) => f.setup)).size).toBe(1);
  });

  it("plays on a board that is no level", () => {
    for (const [, level] of LEVELS)
      expect(level.data.rows).not.toEqual(DEMO.rows);
  });

  it("says each thing in one short sentence", () => {
    const rules = rulesOf(undefined).map((r) => r.text);
    const reach = REACH_AGES.map(reachOf);
    for (const text of [TEXT, ...reach, ...IDEA.map((i) => i.text), ...rules])
      expect(checkText(text)).toEqual([]);
  });
});
