import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  KEY_AT,
  MAZE,
  MOVES,
  PATH,
  ROWS,
  TEXT,
} from "../../src/client/types/maze/guide-data.ts";
import { check, parseMaze } from "../../src/core/types/maze-sim.ts";

const index = ([x, y]: [number, number]) => y * MAZE.w + x;

describe("maze guide data", () => {
  it("is a maze the core accepts, walked to its exit", () => {
    expect(parseMaze({ rows: ROWS })).not.toBeNull();
    expect(MAZE).not.toBeNull();
    expect(check(MAZE, MOVES)).toEqual({ ok: true });
    expect(PATH).toHaveLength(MOVES.length + 1);
  });

  it("passes the key, then its door, then ends on the exit", () => {
    const cells = PATH.map(index);
    const key = cells.findIndex((i) => (MAZE.key[i] ?? -1) >= 0);
    const door = cells.findIndex((i) => (MAZE.door[i] ?? -1) >= 0);
    expect(key).toBeGreaterThan(0);
    expect(door).toBeGreaterThan(key);
    expect(MAZE.door[cells[door] ?? -1]).toBe(MAZE.key[cells[key] ?? -1]);
    expect(cells.at(-1)).toBe(MAZE.exit);
  });

  it("marks where the walk picks up the key, before its door", () => {
    const cells = PATH.map(index);
    expect(MAZE.key[cells[KEY_AT] ?? -1] ?? -1).toBeGreaterThanOrEqual(0);
    const door = cells.findIndex((i) => (MAZE.door[i] ?? -1) >= 0);
    expect(door).toBeGreaterThan(KEY_AT);
  });

  it("keeps the exit behind the door (a wall there: no way out)", () => {
    const shut = ROWS.map((r) => r.replace("A", "#"));
    expect(parseMaze({ rows: shut })).toBeNull();
  });

  it("steps one cell at a time and never on a cell twice", () => {
    PATH.slice(1).forEach(([x, y], i) => {
      const [px, py] = PATH[i] as [number, number];
      expect(Math.abs(x - px) + Math.abs(y - py)).toBe(1);
    });
    expect(new Set(PATH.map(index)).size).toBe(PATH.length);
  });

  it("says it in a few short words", () => {
    expect(checkText(TEXT)).toEqual([]);
  });
});
