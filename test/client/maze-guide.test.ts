import { describe, expect, it } from "vitest";
import e01 from "../../levels/maze/m-e01.json";
import e02 from "../../levels/maze/m-e02.json";
import h01 from "../../levels/maze/m-h01.json";
import h02 from "../../levels/maze/m-h02.json";
import m01 from "../../levels/maze/m-m01.json";
import m02 from "../../levels/maze/m-m02.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  CLOCK_TEXT,
  DEMOS,
  GATE_SAYS,
  GLASS_SAYS,
  gateRulesOf,
  glassRulesOf,
  IDEAS,
  KEY_AT,
  MAZE,
  MOVES,
  PATH,
  partsOf,
  ROWS,
  TEXT,
} from "../../src/client/types/maze/guide-data.ts";
import {
  check,
  type Dir,
  parseMaze,
  startOf,
  step,
} from "../../src/core/types/maze-sim.ts";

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

describe("maze guide with a clock", () => {
  it("is shown only for a level with a clock, with the parts it has", () => {
    for (const data of [undefined, e01.data, m01.data, h01.data])
      expect(partsOf(data)).toBeNull();
    const parts = { until: true, from: true, set: true, ahead: true };
    expect(partsOf(e02.data)).toEqual({
      ...parts,
      from: false,
      ahead: false,
      keys: false,
    });
    expect(partsOf(m02.data)).toEqual({ ...parts, keys: false });
    expect(partsOf(h02.data)).toEqual({ ...parts, keys: true });
  });

  it.each(DEMOS)(
    "bumps once into a shut gate, then wins (keys: $keys)",
    (demo) => {
      const maze = parseMaze(demo.data);
      if (!maze) throw new Error("no maze");
      let state = startOf(maze);
      let walked = "";
      const refused: string[] = [];
      for (const [n, c] of [...demo.moves].entries()) {
        const r = step(maze, state, c as Dir);
        if ("state" in r) {
          state = r.state;
          walked += c;
        } else refused.push(r.reason);
        expect(demo.shots[n + 1]?.state).toEqual(state);
        expect(demo.shots[n + 1]?.refused).toBe("state" in r ? undefined : c);
      }
      expect(refused).toEqual(["gate-shut"]);
      expect(check(maze, walked)).toEqual({ ok: true });
      expect(demo.shots.filter((s) => s.isSolved)).toEqual([demo.shots.at(-1)]);
      expect(maze.door.some((k) => k >= 0)).toBe(demo.keys);
      for (const { data } of [e01, m01, h01, e02, m02, h02])
        expect(data.rows).not.toEqual(demo.data.rows);
    },
  );

  it("says each thing in a few words", () => {
    const all = [true, false].flatMap((until) =>
      [true, false].flatMap((from) => {
        const parts = { until, from, set: true, ahead: true, keys: true };
        return [...gateRulesOf(parts), ...glassRulesOf(parts)];
      }),
    );
    const texts = [CLOCK_TEXT, ...GLASS_SAYS, ...GATE_SAYS.map((s) => s.text)];
    for (const text of [...texts, ...[...IDEAS, ...all].map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
