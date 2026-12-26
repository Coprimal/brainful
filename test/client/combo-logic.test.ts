import { describe, expect, it } from "vitest";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import {
  cameOf,
  cellOf,
  letterOn,
  under,
} from "../../src/client/types/combo/logic.ts";
import { itemsOf, topOf } from "../../src/client/types/combo/Shapes.tsx";
import { checkRoom, HINT_BUDGET, search } from "../../src/core/room.ts";
import {
  type ComboData,
  type ComboGame,
  gameOf,
  hallOf,
  levelProblem,
  type State,
} from "../../src/core/types/combo-sim.ts";

// Rooms written here only, never a real level's.

/** Each with whether one can get lost in it. */
const ROOMS: readonly [name: string, canLose: boolean, data: ComboData][] = [
  [
    "a turntable and a spring",
    false,
    {
      ground: ["1132", "...2", "...0", "...0"],
      items: ["FSG.", "....", "...^", "...."],
      wheels: [{ x: 1, y: 2, middle: 0, arms: "---0" }],
    },
  ],
  [
    "a fan and a turntable",
    true,
    {
      ground: ["3302", "...1", "...0", "...0"],
      items: ["F...", "...W", "....", "...S"],
      wheels: [{ x: 1, y: 2, middle: 0, arms: "1-02" }],
    },
  ],
  [
    "a rail and a spring",
    true,
    {
      ground: ["10020", "30311", "00330", "03313", "00202"],
      items: [".....", ".....", ".....", "S..G.", "F..>."],
      rails: [{ x: 2, y: 0, z: 1, dir: "L", len: 1 }],
    },
  ],
  [
    "a rail that goes up and a fan",
    true,
    {
      ground: ["3320", "1302", "1000", "0000"],
      items: ["..W.", "..GF", "..S.", "...."],
      rails: [{ x: 1, y: 2, z: 0, dir: "^", len: 1 }],
    },
  ],
  [
    "soft ground and a fan",
    true,
    {
      ground: ["23002", "30002", "33230", "22313", "13233"],
      items: ["....G", ".....", "W....", "..F.S", "....."],
      soft: [".#...", "....#", ".....", ".#.#.", "....#"],
    },
  ],
  [
    "a spring, a turntable and a fan",
    false,
    {
      ground: ["11101", "...13", "...31", "...22", "30313"],
      items: [".WS..", ".....", ".....", ".....", "..G<F"],
      wheels: [{ x: 1, y: 2, middle: 1, arms: "1-3-" }],
    },
  ],
  [
    "a spring, a turntable, a fan and a rail",
    false,
    {
      ground: ["22...", "01...", "03...", "22200", "12113"],
      items: ["S....", ".....", ".W...", "G....", "...>F"],
      wheels: [{ x: 3, y: 1, middle: 2, arms: "3300" }],
      rails: [{ x: 3, y: 3, z: 2, dir: "L", len: 2 }],
    },
  ],
];

/** Every position from which a play goes on, each with one that leads there. */
function positions(game: ComboGame): [State, string][] {
  const all = new Map([
    [game.key(game.start), [game.start, ""] as [State, string]],
  ]);
  for (const [state, moves] of all.values()) {
    if (game.isWon(state)) continue;
    for (const m of game.moves(state)) {
      const key = game.key(m.state);
      if (!all.has(key)) all.set(key, [m.state, moves + m.letter]);
    }
  }
  return [...all.values()].filter(([state]) => !game.isWon(state));
}

/** Presses Hint from `moves` until verify accepts the play. */
function follow(game: ComboGame, moves: string) {
  const hints = createHints(game);
  let now = moves;
  for (let n = 0; n < 60 && !checkRoom(game, now).ok; n++)
    now = hints.next(now).moves;
  return now;
}

describe("combo hints", () => {
  it.each(ROOMS)(
    "%s: win from the start and from lost positions",
    (_name, canLose, data) => {
      expect(levelProblem(data)).toBeUndefined();
      const game = gameOf(hallOf(data));
      const lost = positions(game).filter(
        ([state]) => search(game, state, HINT_BUDGET).kind === "none",
      );
      expect(lost.length > 0).toBe(canLose);
      const some = lost.filter((_, n) => n % Math.ceil(lost.length / 8) === 0);
      for (const moves of ["", ...some.map(([, moves]) => moves)])
        expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
    },
  );
});

describe("a tap", () => {
  /** What the taps on `ids` do after `moves`. */
  const taps = (data: ComboData, moves: string, ids: string[]) => {
    const hall = hallOf(data);
    const state = stateOf(gameOf(hall), moves);
    return ids.map((id) => letterOn(hall, state, id));
  };

  it("uses a part made for it, and what the walker stands on", () => {
    // On an arm: the middle is beside it, its button still turns.
    const ids = ["arm 0 3", "hub 0", "button 0", "cell 0"];
    const [, , wheel] = ROOMS[0] as (typeof ROOMS)[number];
    expect(taps(wheel, "1D", ids)).toEqual(["1", "D", "1", undefined]);
  });

  it("steps onto what is beside the walker, but uses what is too high", () => {
    const rail: ComboData = {
      ground: ["000"],
      items: ["S.F"],
      rails: [{ x: 1, y: 0, z: 0, dir: "^", len: 2 }],
    };
    const ids = ["block 0", "send 0 0"];
    expect(taps(rail, "", ids)).toEqual(["R", "1"]);
    expect(taps(rail, "R", ids)).toEqual(["1", "1"]);
    expect(taps(rail, "1", ids)).toEqual(["1", "1"]);
  });

  it("glides over a cell that is not beside the walker", () => {
    const fan: ComboData = { ground: ["20000"], items: ["S..FW"] };
    const ids = ["cell 1", "cell 2", "cell 3"];
    expect(taps(fan, "", ids)).toEqual(["R", "R", undefined]);
  });
});

describe("the combo board", () => {
  const look = { dir: "D" } as const;

  it.each(ROOMS)("%s: is won by taps alone", (_name, _canLose, data) => {
    const hall = hallOf(data);
    const game = gameOf(hall);
    /** What the taps on all that is drawn do, as RoomBoard asks for them. */
    const tapsIn = (state: State) =>
      itemsOf(hall, state, look).flatMap(({ id, ghost }) => {
        if (ghost) return [];
        const { cell } = state.walkers[0] ?? { cell: -1 };
        const to = cellOf(hall, state, id);
        const step = to < 0 ? null : adjacentDir(hall.w, hall.h, cell, to);
        return letterOn(hall, state, id) ?? step ?? [];
      });
    for (const [state] of positions(game)) {
      const taps = tapsIn(state);
      for (const { letter } of game.moves(state))
        expect(taps).toContain(letter);
    }
  });

  it.each(ROOMS)(
    "%s: has the same items all the time, and none jumps",
    (_name, _canLose, data) => {
      const hall = hallOf(data);
      const game = gameOf(hall);
      const idsOf = (items: ReturnType<typeof itemsOf>) =>
        items.map(({ id }) => id).sort();
      const all = idsOf(itemsOf(hall, game.start, look));
      expect(new Set(all).size).toBe(all.length);
      for (const [state] of positions(game)) {
        const before = itemsOf(hall, state, look);
        for (const { letter, state: next } of game.moves(state)) {
          const came = cameOf(hall, state, letter);
          const after = itemsOf(hall, next, { ...look, came });
          expect(idsOf(after)).toEqual(all);
          const [from, to] = [before.at(-1), after.at(-1)];
          if (!from || !to) continue;
          expect(to.box.z1).toBeLessThanOrEqual(topOf(hall));
          expect(
            after.find(({ id }) => id === under(hall, next)),
          ).toBeDefined();
          // The clock takes the walker along a way only from exactly there.
          if (!came?.move.trace.walkers[0]) continue;
          const { x, y, z } = to.via?.[0] ?? { x: 9, y: 9, z: 9 };
          expect(to.box.x0 + x).toBeCloseTo(from.box.x0);
          expect(to.box.y0 + y).toBeCloseTo(from.box.y0);
          expect(to.box.z0 + z).toBeCloseTo(from.box.z0);
        }
        const bump = { letter: "1", n: 1 };
        const other = { ...look, bump, isAirHidden: true };
        expect(idsOf(itemsOf(hall, state, other))).toEqual(all);
      }
    },
  );
});
