import { describe, expect, it } from "vitest";
import e01 from "../../levels/maze/m-e01.json";
import h01 from "../../levels/maze/m-h01.json";
import m01 from "../../levels/maze/m-m01.json";
import {
  displayPath,
  nextStep,
  reviewMoves,
  stateOf,
  walk,
} from "../../src/client/board/maze.ts";
import {
  adjacentDir,
  dirOfKey,
  followDirs,
  swipeDir,
} from "../../src/client/board/steps.ts";
import {
  check,
  type Maze,
  parseMaze,
  startOf,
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
