import { describe, expect, it } from "vitest";
import h01 from "../../levels/gates/gt-h01.json";
import {
  lostFrom,
  nextHint,
  nextStep,
  stateOf,
} from "../../src/client/board/maze.ts";
import { gateOf } from "../../src/client/types/gates/logic.ts";
import {
  check,
  MAX_CLOCK,
  type Maze,
  parseMaze,
  startOf,
  step,
} from "../../src/core/types/maze-sim.ts";

describe("gates logic", () => {
  it("shows on each gate when it lets one in, as the clock counts", () => {
    // On one row, so that a step to the right enters the gate.
    const gate = (entry: { until: number } | { from: number }) =>
      parseMaze({ rows: ["S1..", "...E"], clock: [entry] }) as Maze;
    /** Whether the clock's number is one of those on the gate. */
    const isOn = (label: string, clock: number) => {
      const [first, last = first] = label.split("–");
      return label.endsWith("+")
        ? clock >= Number.parseInt(label, 10)
        : clock >= Number(first) && clock <= Number(last);
    };
    for (let n = 1; n <= MAX_CLOCK; n++)
      for (const m of [gate({ until: n }), gate({ from: n })]) {
        const at = { until: m.until[1] as number, from: m.from[1] as number };
        const isIn = (clock: number) =>
          "state" in step(m, { at: 0, held: 0, clock }, "R");
        for (let clock = 0; clock <= MAX_CLOCK + 2; clock++) {
          const shown = gateOf(at, clock);
          expect(shown?.isOpen).toBe(isIn(clock));
          expect(isOn(shown?.label ?? "", clock)).toBe(isIn(clock));
          // The first number of steps after which it is the other way.
          const left = Array.from({ length: MAX_CLOCK + 2 }, (_, k) => k).find(
            (k) => isIn(clock + k) !== isIn(clock),
          );
          expect(shown?.left).toBe(left ?? null);
        }
      }
  });

  it("goes back from where a shut gate leaves no way, then out", () => {
    const m = parseMaze(h01.data) as Maze;
    // Every position one can get to, by a shortest walk.
    const walks = new Map([[JSON.stringify(startOf(m)), ""]]);
    for (const moves of walks.values()) {
      const state = stateOf(m, moves);
      if (state.at === m.exit || state.clock > m.last) continue;
      for (const dir of ["U", "D", "L", "R"] as const) {
        const r = step(m, state, dir);
        const key = "state" in r ? JSON.stringify(r.state) : "";
        if (key && !walks.has(key)) walks.set(key, moves + dir);
      }
    }
    const stuck = [...walks.values()].filter(
      (moves) =>
        stateOf(m, moves).at !== m.exit &&
        nextStep(m, stateOf(m, moves)) === null,
    );
    expect(stuck.length).toBeGreaterThan(0);
    for (const start of stuck) {
      const lost = lostFrom(m, start) as string;
      expect(start.startsWith(lost)).toBe(true);
      expect(nextHint(m, start)).toEqual({ back: lost.slice(0, -1) });
      let moves = start;
      for (let n = 0; n < 60; n++) {
        const hint = nextHint(m, moves);
        if (!hint) break;
        moves = "back" in hint ? hint.back : moves + hint.dir;
      }
      expect(check(m, moves)).toEqual({ ok: true });
    }
  });
});
