import { describe, expect, it } from "vitest";
import e01 from "../../levels/labyrinth/lb-e01.json";
import h01 from "../../levels/labyrinth/lb-h01.json";
import m01 from "../../levels/labyrinth/lb-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DATA,
  FRAMES,
  MAZE,
  RULES,
  TEXT,
} from "../../src/client/types/labyrinth/guide-data.ts";
import {
  apart,
  cellOf,
  hintTo,
  leadTo,
  lineTo,
  type Maze,
  mazeOf,
  reviewAt,
  stepTo,
  submissionOf,
  tapTo,
  wallPath,
} from "../../src/client/types/labyrinth/logic.ts";
import {
  check,
  type Dir,
  levelProblem,
} from "../../src/core/types/labyrinth-sim.ts";

const LEVELS = [e01, m01, h01].map((l) => ({
  id: l.id,
  m: mazeOf(l.data) as Maze,
}));

describe("labyrinth hints", () => {
  it.each(LEVELS)("lead out of $id from every cell", ({ m }) => {
    for (let i = 0; i < m.from.length; i++) {
      let at = i;
      for (let n = 0; at !== m.b.out.cell && n < 99; n++) {
        const to = hintTo(m, at);
        // Out of a wrong way first, back along the line; then only onwards.
        if (m.way.includes(at)) expect(lineTo(m, to)).toContain(at);
        else expect(lineTo(m, at)).toContain(to);
        expect(m.way).toContain(to);
        at = to;
      }
      const { moves } = submissionOf(m, at);
      expect(check(m.b, moves)).toEqual({ ok: true });
      expect(reviewAt(m, { moves })).toBe(m.b.out.cell);
    }
    expect(reviewAt(m, { moves: "" })).toBe(m.b.in.cell);
    expect(reviewAt(m, null)).toBe(m.b.in.cell);
  });
});

describe("labyrinth line", () => {
  const { b } = MAZE;
  const walk = (at: number, moves: string) =>
    [...moves].reduce((i, dir) => stepTo(b, i, dir as Dir), at);

  it("is as it was after a dead end and back", () => {
    const fork = walk(b.in.cell, "DRR");
    const end = walk(fork, "URR");
    expect(submissionOf(MAZE, end).moves).toBe("DRRURR");
    expect(submissionOf(MAZE, walk(end, "LLD"))).toEqual(
      submissionOf(MAZE, fork),
    );
    expect(apart(MAZE, end, fork)).toBe(3);
  });

  it("follows a finger round the end of a wall, never through one", () => {
    // Below cell 1 is a wall; from cell 1 to cell 6 it is once round its end.
    expect(leadTo(MAZE, 1, { x: 1.5, y: 1.5 })).toBe(6);
    expect(leadTo(MAZE, 1, { x: 1.5, y: 1.1 })).toBeNull();
    // Cells 1 and 2 have a wall between them and a long way round.
    expect(apart(MAZE, 1, 2)).toBe(5);
    expect(leadTo(MAZE, 1, { x: 2.5, y: 0.5 })).toBeNull();
    // Straight on any number of cells, at once.
    expect(leadTo(MAZE, 5, { x: 2.9, y: 1.1 })).toBe(7);
    expect(cellOf(b, { x: 5.2, y: 1 })).toBe(-1);
    expect(leadTo(MAZE, 5, { x: 5.2, y: 1 })).toBeNull();
  });

  it("goes with a tap back along itself or straight ahead only", () => {
    expect(tapTo(MAZE, 0, 5)).toBe(5);
    expect(tapTo(MAZE, 5, 7)).toBe(7);
    expect(tapTo(MAZE, 5, 8)).toBeNull();
    expect(tapTo(MAZE, 4, 0)).toBe(0);
    expect(tapTo(MAZE, 0, 7)).toBeNull();
    expect(tapTo(MAZE, 0, 0)).toBeNull();
  });

  it("never runs past the exit", () => {
    const m = { ...MAZE, b: { ...b, out: { ...b.out, cell: 6 } } };
    expect(leadTo(m, 5, { x: 2.5, y: 1.5 })).toBe(6);
    expect(tapTo(m, 5, 7)).toBe(6);
  });
});

describe("labyrinth walls", () => {
  it.each(LEVELS)("are all drawn for $id, with two gaps", ({ m }) => {
    const { w, h, right, below } = m.b;
    let drawn = 0;
    for (const [, x, y, to, end] of wallPath(m.b).matchAll(
      /M(\d+) (\d+)([HV])(\d+)/g,
    ))
      drawn += Number(end) - Number(to === "H" ? x : y);
    const inner = [...right, ...below].filter(Boolean).length;
    expect(drawn).toBe(inner + 2 * (w + h) - 2);
  });
});

describe("labyrinth guide data", () => {
  it("walks into a dead end, back out and to the exit", () => {
    expect(levelProblem(DATA)).toBeNull();
    for (const [k, f] of FRAMES.slice(1).entries())
      expect(apart(MAZE, FRAMES[k]?.at ?? -1, f.at)).toBe(1);
    expect(FRAMES.some((f) => f.at === 4 && f.ms > 900)).toBe(true);
    expect(FRAMES.at(-1)).toMatchObject({
      at: MAZE.b.out.cell,
      solved: true,
    });
  });

  it("has short text", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
