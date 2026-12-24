import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/climb.ts";
import {
  type Board,
  type ClimbData,
  levelProblem,
  parseBoard,
  replay,
  type State,
  startOf,
  step,
} from "../../src/core/types/climb-sim.ts";
import { SOLVE_BUDGET, solve } from "../../src/core/types/climb-solve.ts";

// Boards written here only, never a real level's.

/** Push the crate to the back edge, climb it, step to the flag. */
const BACK: ClimbData = {
  ground: ["0020", "0000", "0000"],
  items: ["..F.", ".B..", "S..."],
};
/** The flag is up; a crate has to fill the hole in the only way to it. */
const HOLE: ClimbData = {
  ground: ["33333", "11012", "33333"],
  items: [".....", "SB..F", "....."],
};

const level = (data: unknown) => ({ data }) as unknown as Level;
/** A board straight from the maps, also one that no level may have. */
const rough = ({ ground, items }: ClimbData): Board => {
  const cells = [...items.join("")];
  return {
    w: (ground[0] as string).length,
    h: ground.length,
    ground: [...ground.join("")].map(Number),
    start: cells.indexOf("S"),
    flag: cells.indexOf("F"),
    crates: cells.flatMap((c, i) => (c === "B" ? [i] : [])),
  };
};
const row = (ground: string, items: string) => {
  const board = rough({ ground: [ground], items: [items] });
  return { board, start: startOf(board) };
};

describe("climb verify", () => {
  it("accepts its own solution", () => {
    for (const data of [BACK, HOLE]) {
      expect(schema.safeParse(data).success).toBe(true);
      const found = solution(data);
      expect(found).not.toBeNull();
      expect(verify(level(data), found)).toEqual({ ok: true });
    }
    expect(solution(BACK)?.moves).toHaveLength(4);
  });

  it("refuses two steps up, the edge and an end off the flag", () => {
    const run = (moves: unknown) => verify(level(BACK), { moves });
    expect(run("RRU")).toEqual({ ok: false, reason: "not-solved" });
    expect(run("RRUU")).toEqual({ ok: false, reason: "too-high" });
    expect(run("L")).toEqual({ ok: false, reason: "edge" });
    expect(run("RUURX")).toEqual({ ok: false, reason: "invalid-submission" });
    expect(run("LR".repeat(1_001))).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
  });
});

describe("climb step", () => {
  it("climbs a crate that stands against a wall, never pushes it", () => {
    for (const [ground, items] of [
      ["001", "SB."],
      ["00", "SB"], // the board's edge
      ["000", "SBB"], // another crate
    ] as const) {
      const { board, start } = row(ground, items);
      expect(step(board, start, "R")).toEqual({
        kind: "up",
        state: { at: 1, crates: start.crates },
      });
    }
  });

  it("a pushed crate falls into a hole and fills it", () => {
    const { board, start } = row("1101", "SB..");
    const pushed = step(board, start, "R");
    expect(pushed).toEqual({
      kind: "push",
      crate: 0,
      state: { at: 1, crates: [{ cell: 2, z: 0 }] },
    });
    expect(step(board, (pushed as { state: State }).state, "R")).toMatchObject({
      kind: "walk",
    });
  });

  it("a crate in front of the flag is climbed, not pushed onto it", () => {
    const { board, start } = row("000", "SBF");
    expect(step(board, start, "R")).toMatchObject({ kind: "up" });
  });

  it("of two crates on one cell only the upper one can be pushed", () => {
    const { board } = row("0000", "S..F");
    const crates = [
      { cell: 1, z: 0 },
      { cell: 1, z: 1 },
    ];
    expect(step(board, { at: 0, crates }, "R")).toEqual({ reason: "too-high" });
    const above = row("1000", "S...").board;
    expect(step(above, { at: 0, crates }, "R")).toMatchObject({
      kind: "push",
      state: { crates: [crates[0], { cell: 2, z: 0 }] },
    });
  });
});

describe("climb levelProblem", () => {
  it("refuses a level that needs no push, also with a crate as the step", () => {
    const flat = { ground: ["0000"], items: ["S.FB"] };
    const stepOn = { ground: ["0002"], items: ["S.BF"] };
    for (const data of [flat, stepOn]) {
      expect(levelProblem(data)).toBe("needs-no-push");
      expect(schema.safeParse(data).success).toBe(false);
      expect(verify(level(data), { moves: "RR" })).toEqual({
        ok: false,
        reason: "invalid-level",
      });
    }
  });

  it("names each other problem", () => {
    const { ground, items } = BACK;
    const cases: [unknown, string][] = [
      [null, "not-an-object"],
      [{ ground }, "size"],
      [{ ground: [], items: [] }, "size"],
      [{ ground: ["0000000"], items: ["S.....F"] }, "size"],
      [{ ground, items: items.slice(1) }, "size"],
      [{ ground: [7], items: ["S"] }, "not-text"],
      [{ ground: ["0020", "000", "0000"], items }, "not-rectangular"],
      [{ ground: ["0040", "0000", "0000"], items }, "bad-height"],
      [{ ground, items: ["..F.", ".b..", "S..."] }, "bad-character"],
      [{ ground, items: ["..F.", ".B..", "...."] }, "starts"],
      [{ ground, items: ["..FF", ".B..", "S..."] }, "flags"],
      [{ ground, items: ["..F.", "....", "S..."] }, "no-crate"],
      [{ ground, items: ["BBF.", ".B.B", "S..."] }, "too-many-crates"],
    ];
    for (const [data, problem] of cases) {
      expect(levelProblem(data)).toBe(problem);
      expect(parseBoard(data)).toBeNull();
      expect(schema.safeParse(data).success).toBe(false);
    }
    expect(schema.safeParse({ ...BACK, extra: 1 }).success).toBe(false);
  });
});

describe("climb solve", () => {
  it("tells no way from a search that ran out", () => {
    const board = parseBoard(BACK) as Board;
    // The crate went into the corner, two cells from the flag's block.
    const { states } = replay(board, "RUDLUR");
    const last = states[states.length - 1] as State;
    expect(solve(board, last, SOLVE_BUDGET).kind).toBe("found");
    const stuck = { at: 8, crates: [{ cell: 0, z: 0 }] };
    expect(solve(board, stuck, SOLVE_BUDGET)).toEqual({ kind: "none" });
    expect(solve(board, startOf(board), 2)).toEqual({ kind: "unknown" });
  });

  it("direct: one push and at most eight moves", () => {
    expect(direct(BACK)).toBe(true);
    // Two holes on the only way.
    const two = { ground: ["110102"], items: ["SB.B.F"] };
    expect(solution(two)).not.toBeNull();
    expect(direct(two)).toBe(false);
  });
});

describe("climb seen", () => {
  it("home, turned, lost, never", () => {
    const back = {
      ground: ["2000", "0000", "0000"],
      items: ["F...", "..B.", "...S"],
    };
    expect(seen(back)).toBe("home");
    // The same board seen from behind: its block hides what lies past it.
    const front = {
      ground: ["0000", "0000", "0200"],
      items: ["...S", "..B.", ".F.."],
    };
    expect(seen(front)).toBe("turned");
    // Here the walker starts behind that block.
    const behind = { ...front, items: ["....", ".SB.", ".F.."] };
    expect(seen(behind)).toBe("lost");
    // A pit the crate has to fill, and one the way only leads through.
    expect(seen(HOLE)).toBe("never");
    const pit = {
      ground: ["1111", "3011", "1111"],
      items: ["....", "F...", "SB.."],
    };
    expect(seen(pit)).toBe("never");
  });
});
