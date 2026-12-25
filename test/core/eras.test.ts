import { describe, expect, it } from "vitest";
import e01 from "../../levels/eras/er-e01.json";
import h01 from "../../levels/eras/er-h01.json";
import m01 from "../../levels/eras/er-m01.json";
import type { Level } from "../../src/core/level.ts";
import { HINT_BUDGET, replayRoom, search } from "../../src/core/room.ts";
import {
  direct,
  type ErasData,
  idle,
  schema,
  solution,
  verify,
} from "../../src/core/types/eras.ts";
import {
  gameOf,
  isTree,
  jump,
  type Place,
  parsePlace,
  type State,
  step,
} from "../../src/core/types/eras-sim.ts";

const LEVELS = [
  ["er-e01", e01],
  ["er-m01", m01],
  ["er-h01", h01],
] as const;

// The rules are tested on boards written here only, never a real level's.

/** Push the crate onto the sapling then, and it can be pushed on now. */
const GROVE: ErasData = { rows: ["SBt.", "##F#"] };

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });
const placeOf = (...rows: string[]) => parsePlace({ rows }) as Place;

/** The state after `moves`, which must all be legal. */
function played(place: Place, moves: string): State {
  const { states, isLegal } = replayRoom(gameOf(place), moves);
  expect(isLegal, moves).toBe(true);
  return states.at(-1) as State;
}

describe("eras", () => {
  it("accepts its own solution, won in the present only", () => {
    expect(schema.safeParse(GROVE).success).toBe(true);
    const found = solution(GROVE)?.moves ?? "";
    expect(found).toHaveLength(5);
    expect(play(GROVE, found)).toEqual({ ok: true });
    expect(play(GROVE, "JRJRD")).toEqual({ ok: true });
    expect(play(GROVE, "JRJR").reason).toBe("not-solved");
    expect(play(GROVE, "R").reason).toBe("illegal-move");
    expect(play(GROVE, "JX").reason).toBe("invalid-submission");
    // On the flag's cell, but in the past.
    expect(play({ rows: ["SF", ".B"] }, "JR").reason).toBe("not-solved");
    expect(direct(GROVE)).toBe(true);
  });

  it("a push in the past puts every crate of the present where it stands then", () => {
    const place = placeOf("SB..", "B..F", "....");
    const crates = (moves: string) => {
      const { then, now } = played(place, moves);
      return [then, now];
    };
    expect(crates("R")).toEqual([
      [1, 4],
      [2, 4],
    ]);
    // The other crate is pushed then; the first one goes back as well.
    expect(crates("RLJD")).toEqual([
      [1, 8],
      [1, 8],
    ]);
  });

  it("a push in the present leaves the past alone", () => {
    const { then, now } = played(placeOf("SB..", "...F"), "RR");
    expect([then, now]).toEqual([[1], [3]]);
  });

  it("a sapling is no tree while a crate stands on it then", () => {
    const place = placeOf("SBt.", "...F");
    const isGrown = (moves: string) =>
      isTree(place, played(place, moves).then, 2);
    expect(isGrown("")).toBe(true);
    expect(isGrown("JR")).toBe(false);
    // Pushed away in the present only, it still stands there then.
    expect(isGrown("JRJR")).toBe(false);
    expect(isGrown("JRR")).toBe(true);
    expect(step(place, played(place, ""), "R")).toEqual({
      reason: "crate-blocked",
    });
  });

  it("refuses a jump into a wall, a tree and a crate", () => {
    const into = (place: Place, moves: string) =>
      jump(place, played(place, moves));
    expect(into(placeOf("SrBF"), "R")).toEqual({ reason: "wall" });
    expect(into(placeOf("StBF"), "JR")).toEqual({ reason: "tree" });
    // Its crate has been pushed on now, not then.
    expect(into(placeOf("SB.F"), "R")).toEqual({ reason: "crate" });
    expect(play({ rows: ["SrBF"] }, "RJ").reason).toBe("illegal-move");
  });

  it("lets no crate onto the flag, in neither time", () => {
    const place = placeOf("SBF");
    for (const moves of ["", "J"])
      expect(step(place, played(place, moves), "R")).toEqual({
        reason: "crate-blocked",
      });
  });

  it("is idle when no push in the past is needed", () => {
    expect(idle(GROVE)).toBe(false);
    expect(idle({ rows: ["SB..", "##F#"] })).toBe(true);
  });

  it("refuses a wrong number of crates, characters and sizes", () => {
    const has = (...rows: string[]) => schema.safeParse({ rows }).success;
    expect(has("SBBF")).toBe(true);
    expect(has("S..F")).toBe(false);
    expect(has("SBBBF")).toBe(false);
    expect(has("SBxF")).toBe(false);
    expect(has("SB.F..")).toBe(true);
    expect(has("SB.F...")).toBe(false);
    expect(has("SB.F", "...")).toBe(false);
    expect(parsePlace({ rows: "SBF" })).toBeNull();
  });

  it.each(LEVELS)("%s accepts its own solution", (_, { data }) => {
    expect(verify(level(data), solution(data))).toEqual({ ok: true });
  });

  // Searched to the end, past the flag too, within the budget of one hint: so
  // no search from any position runs out, and hints and dead ends are exact.
  it.each(LEVELS)("%s fits the hint budget as a whole", (_, { data }) => {
    const game = gameOf(parsePlace(data) as Place);
    const all = { ...game, isWon: () => false };
    expect(search(all, game.start, HINT_BUDGET).kind).toBe("none");
  });
});
