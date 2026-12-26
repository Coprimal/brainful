import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  type EchoData,
  idle,
  schema,
  solution,
  verify,
} from "../../src/core/types/echo.ts";
import {
  cellsAt,
  MAX_TICKS,
  type Place,
  type Play,
  parsePlace,
  replay,
  step,
} from "../../src/core/types/echo-sim.ts";
import { solve } from "../../src/core/types/echo-solve.ts";

// The rules are tested on boards written here only, never a real level's.

/** One stays on the plate, the other goes through the door. */
const PAIR: EchoData = { rows: ["...S", "...#", ".##F", ".a.A"], selves: 2 };
/** The first opens A for the second, who opens B for the third. */
const CHAIN: EchoData = { rows: ["aSAb", "##B#", "##F#"], selves: 3 };
const ROW: EchoData = { rows: ["aSAF"], selves: 3 };

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

/** The place and the play after `moves`, which must all be legal. */
function played(data: EchoData, moves: string): [Place, Play] {
  const place = parsePlace(data) as Place;
  const r = replay(place, moves);
  expect(r.isLegal, moves).toBe(true);
  return [place, r.play];
}

describe("echo", () => {
  it.each([PAIR, CHAIN, ROW])("accepts its own solution: %o", (data) => {
    expect(schema.safeParse(data).success).toBe(true);
    expect(play(data, solution(data)?.moves ?? "")).toEqual({ ok: true });
  });

  it("is won only when the play ends on the flag, within its selves and ticks", () => {
    const won = "LDLLDDRBLDLLDDRRRU";
    expect(play(PAIR, won)).toEqual({ ok: true });
    expect(solution(PAIR)?.moves).toHaveLength(won.length);
    expect(play(PAIR, `${won}D`).reason).toBe("not-solved");
    expect(play(PAIR, `${won}DU`)).toEqual({ ok: true });
    expect(play(PAIR, `${won}B`).reason).toBe("illegal-move");
    expect(play(PAIR, "U").reason).toBe("illegal-move");
    const long = "W".repeat(MAX_TICKS);
    expect(play(PAIR, long).reason).toBe("not-solved");
    expect(play(PAIR, `${long}W`).reason).toBe("illegal-move");
    expect(play(PAIR, "X").reason).toBe("invalid-submission");
  });

  it("opens a door for later selves only", () => {
    const early = played(ROW, "LB");
    // At tick 0 the first self is not on the plate yet.
    expect(step(...early, "R")).toEqual({ reason: "door" });
    expect(play(ROW, "LBWRR")).toEqual({ ok: true });
    // Two would do if the second could let the first one in.
    expect(idle(CHAIN)).toBe(false);
  });

  it("keeps a door open while somebody stands in it", () => {
    // The first self has left the plate again at tick 2.
    expect(play(ROW, "LRBWRBWWRR")).toEqual({ ok: true });
    expect(step(...played(ROW, "LRBWBWW"), "R")).toEqual({ reason: "door" });
  });

  it("repeats a past walk whatever later selves do, then stands", () => {
    for (const later of ["", "WWWW", "LWWW", "WRRL", "LBWRRW"]) {
      const [, now] = played(ROW, `LRLB${later}`);
      expect([0, 1, 2, 3, 9].map((t) => cellsAt(now, t)[0])).toEqual([
        1, 0, 1, 0, 0,
      ]);
    }
  });

  it("finds the way on from the middle of a play, or that there is none", () => {
    for (const moves of ["LDLLDDRB", "LDLLDDRBLDLL", "LLR"]) {
      const on = solve(...played(PAIR, moves));
      expect(play(PAIR, moves + on)).toEqual({ ok: true });
    }
    // The first self went on from the plate, or never came to it.
    expect(solve(...played(PAIR, "LDLLDDRRB"))).toBeNull();
    expect(solve(...played(PAIR, "LLB"))).toBeNull();
    expect(solve(...played(PAIR, "LDLLDDRBLDLLDDRRRU"))).toBe("");
  });

  it("is idle when one self fewer is enough, direct with one helper", () => {
    expect([idle(PAIR), direct(PAIR)]).toEqual([false, true]);
    expect([idle(ROW), direct(ROW)]).toEqual([true, false]);
    expect(direct(CHAIN)).toBe(false);
    // One tick more than an easy level may have.
    const far = { rows: ["...S#", "...##", ".###F", ".a..A"], selves: 2 };
    expect(solution(far)?.moves.split("B")[1]).toHaveLength(11);
    expect(direct(far)).toBe(false);
  });

  it("refuses wrong pieces, sizes and numbers of selves", () => {
    const has = (rows: string[], selves: unknown = 2) =>
      schema.safeParse({ rows, selves }).success;
    expect(has(["aSAF"])).toBe(true);
    expect(has(["aSAFA."])).toBe(true);
    for (const row of [
      ["aSA."],
      ["aSAFS"],
      ["S..F"],
      ["aS.F"],
      ["bSAF"],
      ["aSAFa"],
      ["aSAxF"],
      ["AaSAFA"],
      ["aSAF..."],
      ["aSAF", "..."],
      [],
    ])
      expect(has(row), row.join("/")).toBe(false);
    expect(has(["aSAF"], 1)).toBe(false);
    expect(has(["aSAF"], 4)).toBe(false);
    expect(schema.safeParse({ ...PAIR, more: 1 }).success).toBe(false);
  });
});
