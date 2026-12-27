import { describe, expect, it } from "vitest";
import e01 from "../../levels/push/p-e01.json";
import h01 from "../../levels/push/p-h01.json";
import m01 from "../../levels/push/p-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  MOVES,
  PATH,
  STATES,
  TEXT,
} from "../../src/client/types/push/guide-data.ts";
import {
  type Board,
  createHints,
  isDead,
  stateOf,
} from "../../src/client/types/push/logic.ts";
import { check, parseBoard, replay } from "../../src/core/types/push-sim.ts";
import { stuckCrates } from "../../src/core/types/push-solve.ts";

const boardOf = (level: { data: unknown }) => parseBoard(level.data) as Board;

/** Presses Hint from `moves` until verify accepts the play. */
function follow(
  board: Board,
  hints: ReturnType<typeof createHints>,
  moves: string,
): { moves: string; backs: number } {
  let now = moves;
  let backs = 0;
  for (let n = 0; n < 200 && !check(board, now).ok; n++) {
    const hint = hints.next(now);
    if (hint.kind === "back") backs++;
    now = hint.moves;
  }
  return { moves: now, backs };
}

describe("push hints", () => {
  it.each([
    ["p-e01", e01],
    ["p-m01", m01],
    ["p-h01", h01],
  ])("%s: end solved from the start", (_id, level) => {
    const board = boardOf(level);
    const end = follow(board, createHints(board), "");
    expect(check(board, end.moves)).toEqual({ ok: true });
    expect(end.backs).toBe(0);
  });

  // Walls all round; the first crate can go right to its spot or up into the
  // dead corner row.
  const DEAD = boardOf({
    data: { rows: ["#####", "#   #", "# B.#", "#@  #", "#####"] },
  });

  it("go back from a crate stuck in a corner, then end solved", () => {
    const stuck = "RU"; // the crate is against the top wall, off its spot
    expect(stateOf(DEAD, stuck).crates).not.toEqual(DEAD.crates);
    const hints = createHints(DEAD);
    const back = hints.next(stuck);
    expect(back).toEqual({ kind: "back", moves: "R" });
    const end = follow(DEAD, hints, stuck);
    expect(check(DEAD, end.moves)).toEqual({ ok: true });
  });

  it("still end solved after a hint off the solution and a reset", () => {
    const board = boardOf(m01);
    const hints = createHints(board);
    // A push the solution does not make: a second way is found from there.
    const off = firstOther(board, hints);
    follow(board, hints, off);
    const end = follow(board, hints, "");
    expect(check(board, end.moves)).toEqual({ ok: true });
  });
});

/** A play whose last step pushes a crate the first hint does not push so. */
function firstOther(
  board: Board,
  hints: ReturnType<typeof createHints>,
): string {
  const hinted = stateOf(board, hints.next("").moves).crates.join();
  let ring = [""];
  for (let n = 0; n < 12; n++) {
    const next: string[] = [];
    const seen = new Set<number>();
    for (const m of ring)
      for (const d of "UDLR") {
        const r = replay(board, m + d);
        if (!("state" in r)) continue;
        const crates = r.state.crates.join();
        if (crates !== board.crates.join()) {
          if (crates !== hinted) return m + d;
          continue;
        }
        if (seen.has(r.state.at)) continue;
        seen.add(r.state.at);
        next.push(m + d);
      }
    ring = next;
  }
  throw new Error("no other push");
}

describe("push dead ends", () => {
  it("are told for a crate in a corner, never while a way is left", () => {
    const board = boardOf({
      data: { rows: ["@ .  ", "..  #", "  BB ", "# B  ", "  #  "] },
    });
    // The top right corner, above a wall, as a player got it.
    const dead = { at: 3, crates: [4, 11, 17] };
    expect(isDead(board, dead)).toBe(true);
    expect(stuckCrates(board, dead)).toEqual([4]);
    const hints = createHints(board);
    let moves = "";
    while (!check(board, moves).ok) {
      expect(isDead(board, stateOf(board, moves)), moves).toBe(false);
      moves = hints.next(moves).moves;
    }
  });
});

describe("push guide data", () => {
  it("is a legal play that ends solved, never on a cell twice", () => {
    expect(check(BOARD, MOVES)).toEqual({ ok: true });
    expect(STATES).toHaveLength(MOVES.length + 1);
    expect(new Set(PATH.map(String)).size).toBe(PATH.length);
  });

  it("says it in a few short words", () => {
    expect(checkText(TEXT)).toEqual([]);
  });
});
