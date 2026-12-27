import { describe, expect, it } from "vitest";
import e01 from "../../levels/gates/gt-e01.json";
import h01 from "../../levels/gates/gt-h01.json";
import m01 from "../../levels/gates/gt-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  CLOCK_TEXT,
  DEMOS,
  GATE_SAYS,
  GLASS_SAYS,
  gateRulesOf,
  glassRulesOf,
  IDEAS,
  partsOf,
} from "../../src/client/types/gates/guide-data.ts";
import {
  check,
  type Dir,
  parseMaze,
  startOf,
  step,
} from "../../src/core/types/maze-sim.ts";

describe("gates guide", () => {
  it("shows the parts a level has, all of them without a level", () => {
    const parts = { until: true, from: true, set: true, ahead: true };
    expect(partsOf(undefined)).toEqual({ ...parts, keys: true });
    expect(partsOf(e01.data)).toEqual({
      ...parts,
      from: false,
      ahead: false,
      keys: false,
    });
    expect(partsOf(m01.data)).toEqual({ ...parts, keys: false });
    expect(partsOf(h01.data)).toEqual({ ...parts, keys: true });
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
      for (const { data } of [e01, m01, h01])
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
