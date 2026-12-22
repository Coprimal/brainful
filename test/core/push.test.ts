import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { schema, solution, verify } from "../../src/core/types/push.ts";
import {
  type Board,
  levelProblem,
  parseBoard,
  startOf,
  step,
} from "../../src/core/types/push-sim.ts";
import { SOLVE_BUDGET, solve } from "../../src/core/types/push-solve.ts";

// Maps written here only, never a real level's.
//
// Two crates, each one push right of home: push the top one, step down, push
// the bottom one.
const TWO = ["@B. ", "  B."];
const SOLUTION = "RDR";

const makeLevel = (data: unknown) => ({ data }) as unknown as Level;
const board = (...rows: string[]) => parseBoard({ rows }) as Board;

const two = makeLevel({ rows: TWO });
const run = (moves: unknown) => verify(two, { moves });

describe("push verify", () => {
  it("accepts moves that bring every crate home", () => {
    expect(run(SOLUTION)).toEqual({ ok: true });
    // Legal moves after the win.
    expect(run(`${SOLUTION}LR`)).toEqual({ ok: true });
  });

  it("rejects moves that leave one crate off its spot", () => {
    expect(run("R")).toEqual({ ok: false, reason: "not-solved" });
    expect(run("")).toEqual({ ok: false, reason: "not-solved" });
  });

  it("a blocked step changes nothing and is rejected", () => {
    const cases: [string[], "wall" | "crate-blocked"][] = [
      [["@#B."], "wall"],
      [["#B.", "  @"], "wall"], // the map's edge
      [["@B#."], "crate-blocked"],
      [[".@B"], "crate-blocked"], // the crate at the map's edge
      [["@BB.."], "crate-blocked"],
    ];
    for (const [rows, reason] of cases) {
      const b = board(...rows);
      const s = startOf(b);
      expect(step(b, s, "R")).toEqual({ reason });
      expect(s).toEqual(startOf(b));
      expect(verify(makeLevel({ rows }), { moves: "R" })).toEqual({
        ok: false,
        reason,
      });
    }
  });

  it("a push moves one crate, keeps its index and the old state", () => {
    const b = board(...TWO);
    const s = startOf(b);
    expect(step(b, s, "R")).toEqual({
      state: { at: 1, crates: [2, 6] },
      pushed: 1,
    });
    expect(step(b, s, "D")).toEqual({
      state: { at: 4, crates: [1, 6] },
      pushed: -1,
    });
    expect(s).toEqual({ at: 0, crates: [1, 6] });
  });

  it("rejects malformed submissions", () => {
    for (const bad of ["RX", "r", 7, null, ["R"], "LR".repeat(1_001)]) {
      expect(run(bad)).toEqual({ ok: false, reason: "invalid-submission" });
    }
    expect(verify(two, { moves: SOLUTION, extra: 1 })).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
  });

  it("rejects an invalid level, whatever the moves", () => {
    for (const data of [null, { rows: [] }, { rows: ["@B"] }]) {
      expect(verify(makeLevel(data), { moves: "R" })).toEqual({
        ok: false,
        reason: "invalid-level",
      });
    }
  });
});

describe("push levelProblem", () => {
  it("accepts a valid map", () => {
    for (const rows of [TWO, ["+B*"]]) {
      expect(levelProblem({ rows })).toBeUndefined();
      expect(schema.safeParse({ rows }).success).toBe(true);
    }
  });

  it("names each problem", () => {
    const cases: [unknown, string][] = [
      [null, "not-an-object"],
      [{ rows: [] }, "size"],
      [{ rows: ["@B.        "] }, "size"],
      [{ rows: [7] }, "not-text"],
      [{ rows: ["@B.", ".."] }, "not-rectangular"],
      [{ rows: ["@B.x"] }, "bad-character"],
      [{ rows: [" B."] }, "players"],
      [{ rows: ["@B+"] }, "players"],
      [{ rows: ["@ ."] }, "no-crate"],
      [{ rows: ["@BBBBB", " ....."] }, "too-many-crates"],
      [{ rows: ["@B.."] }, "spots-not-crates"],
      [{ rows: ["@ *"] }, "already-solved"],
    ];
    for (const [data, problem] of cases) {
      expect(levelProblem(data)).toBe(problem);
      expect(parseBoard(data)).toBeNull();
      expect(schema.safeParse(data).success).toBe(false);
    }
  });

  it("schema rejects an unknown key", () => {
    expect(schema.safeParse({ rows: TWO, extra: 1 }).success).toBe(false);
  });
});

describe("push solve", () => {
  const from = (budget: number, ...rows: string[]) => {
    const b = board(...rows);
    return solve(b, startOf(b), budget);
  };

  it("finds moves verify accepts", () => {
    // The player has to walk round the crate to push it back left.
    const rows = ["     ", ".@B  ", "   B.", "     "];
    const sub = solution({ rows });
    expect(sub).not.toBeNull();
    expect(verify(makeLevel({ rows }), sub)).toEqual({ ok: true });
  });

  it("says none when no moves can solve it", () => {
    // A crate in a corner off its spot, then two crates in each other's way.
    expect(from(SOLVE_BUDGET, "@  ", " . ", "  B")).toEqual({ kind: "none" });
    expect(from(SOLVE_BUDGET, "@BB..")).toEqual({ kind: "none" });
    expect(solution({ rows: ["@BB.."] })).toBeNull();
  });

  it("says unknown, not none, when the budget runs out", () => {
    expect(from(1, ...TWO)).toEqual({ kind: "unknown" });
  });

  it("a solved position needs no moves", () => {
    const b = board(...TWO);
    expect(solve(b, { at: 0, crates: [7, 2] }, 1)).toEqual({
      kind: "found",
      moves: "",
    });
  });
});
