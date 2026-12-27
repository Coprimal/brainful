import { describe, expect, it } from "vitest";
import e01 from "../../levels/maze/m-e01.json";
import h01 from "../../levels/maze/m-h01.json";
import h02 from "../../levels/maze/m-h02.json";
import m01 from "../../levels/maze/m-m01.json";
import {
  adjacentDir,
  dirOfKey,
  followDirs,
  swipeDir,
} from "../../src/client/board/steps.ts";
import {
  displayPath,
  gateOf,
  lostFrom,
  nextHint,
  nextStep,
  reviewMoves,
  stateOf,
  walk,
} from "../../src/client/types/maze/logic.ts";
import {
  check,
  MAX_CLOCK,
  type Maze,
  parseMaze,
  startOf,
  step,
} from "../../src/core/types/maze-sim.ts";

const maze = (rows: string[]): Maze => {
  const m = parseMaze({ rows });
  if (!m) throw new Error("bad test map");
  return m;
};

// Made up here: the key `a` down a dead end, its door on the way to the exit.
//   S . . #
//   . # A #
//   a # . E
const KEYED = maze(["S..#", ".#A#", "a#.E"]);

/** Plays `moves` with `walk`, as the view does; stops at the first refusal. */
function play(m: Maze, moves: string): string {
  let walked = "";
  let state = startOf(m);
  for (const c of moves) {
    const r = walk(m, walked, state, c as "U" | "D" | "L" | "R");
    if (!("moves" in r)) break;
    walked = r.moves;
    state = r.state;
  }
  return walked;
}

describe("maze logic: the drawn path", () => {
  it("erases the loop of a trip to a key and back", () => {
    const moves = play(KEYED, "DDUURR");
    // Every step is kept for the submission...
    expect(moves).toBe("DDUURR");
    expect(stateOf(KEYED, moves).held).toBe(1);
    // ...but the path is drawn without the trip down and back.
    expect(displayPath(KEYED, moves)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
  });

  it("draws a walk with no loop as walked", () => {
    expect(displayPath(KEYED, "DD")).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
    ]);
    expect(displayPath(KEYED, "")).toEqual([[0, 0]]);
  });

  it("brings an erased loop back when the step after it is undone", () => {
    const moves = play(KEYED, "DDU");
    expect(displayPath(KEYED, moves)).toEqual([
      [0, 0],
      [0, 1],
    ]);
    expect(displayPath(KEYED, moves.slice(0, -1))).toHaveLength(3);
  });
});

describe("maze logic: a step", () => {
  it("does not walk through a locked door, nor record it", () => {
    const at = stateOf(KEYED, "RR");
    expect(walk(KEYED, "RR", at, "D")).toEqual({ reason: "door-locked" });
  });

  it("opens the door once its key is held", () => {
    const moves = "DDUURR";
    const r = walk(KEYED, moves, stateOf(KEYED, moves), "D");
    expect(r).toEqual({
      moves: "DDUURRD",
      state: { at: 6, held: 1, clock: 7 },
    });
  });

  it("does nothing into a wall or off the map", () => {
    const s = startOf(KEYED);
    expect(walk(KEYED, "", s, "U")).toEqual({ reason: "off-map" });
    expect(walk(KEYED, "R", stateOf(KEYED, "R"), "D")).toEqual({
      reason: "wall",
    });
  });
});

describe("maze logic: the hint", () => {
  const levels = [
    ["m-e01", e01.data.rows, 7],
    ["m-m01", m01.data.rows, 40],
    ["m-h01", h01.data.rows, 113],
  ] as const;

  for (const [id, rows, shortest] of levels) {
    it(`walks ${id} to the exit in ${shortest} steps`, () => {
      const m = maze([...rows]);
      let moves = "";
      let state = startOf(m);
      for (let n = 0; n < shortest; n++) {
        const dir = nextStep(m, state);
        if (!dir) break;
        const r = walk(m, moves, state, dir);
        if (!("moves" in r)) throw new Error(`hint into ${r.reason}`);
        moves = r.moves;
        state = r.state;
      }
      expect(moves).toHaveLength(shortest);
      expect(check(m, moves)).toEqual({ ok: true });
      expect(nextStep(m, state)).toBeNull();
    });
  }

  it("finds the way from a detour, fetching the key first", () => {
    let moves = play(KEYED, "R");
    for (let n = 0; n < 20; n++) {
      const dir = nextStep(KEYED, stateOf(KEYED, moves));
      if (!dir) break;
      moves += dir;
    }
    expect(check(KEYED, moves)).toEqual({ ok: true });
  });
});

describe("maze logic: input", () => {
  it("maps the arrows and WASD, either case", () => {
    expect(dirOfKey("ArrowUp")).toBe("U");
    expect(dirOfKey("s")).toBe("D");
    expect(dirOfKey("A")).toBe("L");
    expect(dirOfKey("d")).toBe("R");
    expect(dirOfKey("Enter")).toBeNull();
    expect(dirOfKey("x")).toBeNull();
  });

  it("follows the finger along the axis it reaches more", () => {
    expect(followDirs([1, 1], { x: 1.6, y: 1.4 })).toEqual([]);
    expect(followDirs([1, 1], { x: 2.6, y: 1.4 })).toEqual(["R"]);
    expect(followDirs([1, 1], { x: 2.2, y: 0.2 })).toEqual(["U", "R"]);
    expect(followDirs([1, 1], { x: 0.1, y: 2.3 })).toEqual(["L", "D"]);
  });

  it("stays put with the finger right on a cell edge (no back and forth)", () => {
    expect(followDirs([1, 1], { x: 2, y: 1.5 })).toEqual([]);
    expect(followDirs([2, 1], { x: 2, y: 1.5 })).toEqual([]);
    expect(followDirs([1, 1], { x: 1.5, y: 1 })).toEqual([]);
    expect(followDirs([1, 0], { x: 1.5, y: 1 })).toEqual([]);
  });

  it("reads a swipe as one step, past a small move", () => {
    expect(swipeDir(0.1, 0.05, 0.3)).toBeNull();
    expect(swipeDir(-0.8, 0.3, 0.3)).toBe("L");
    expect(swipeDir(0.2, 1.4, 0.3)).toBe("D");
  });

  it("steps onto a tapped neighbour only", () => {
    expect(adjacentDir(KEYED.w, KEYED.h, 0, 1)).toBe("R");
    expect(adjacentDir(KEYED.w, KEYED.h, 0, 4)).toBe("D");
    expect(adjacentDir(KEYED.w, KEYED.h, 0, 5)).toBeNull();
    expect(adjacentDir(KEYED.w, KEYED.h, 3, 4)).toBeNull();
  });
});

describe("maze logic: review", () => {
  it("shows a verified walk and drops anything else", () => {
    expect(reviewMoves(KEYED, { moves: "DDUURRDD" })).toBe("");
    const good = "DDUURRDDR";
    expect(check(KEYED, good)).toEqual({ ok: true });
    expect(reviewMoves(KEYED, { moves: good })).toBe(good);
    expect(reviewMoves(KEYED, { moves: "RR" })).toBe("");
    expect(reviewMoves(KEYED, { moves: 42 })).toBe("");
    expect(reviewMoves(KEYED, { moves: "RRX" })).toBe("");
    expect(reviewMoves(KEYED, null)).toBe("");
    expect(reviewMoves(KEYED, "DDUURRDDR")).toBe("");
  });
});

describe("maze logic: gates and the clock", () => {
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
    const m = parseMaze(h02.data) as Maze;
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
