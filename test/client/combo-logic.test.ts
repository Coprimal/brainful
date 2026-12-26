import { describe, expect, it } from "vitest";
import e01 from "../../levels/combo/cr-e01.json";
import e02 from "../../levels/combo/cr-e02.json";
import h01 from "../../levels/combo/cr-h01.json";
import m01 from "../../levels/combo/cr-m01.json";
import m02 from "../../levels/combo/cr-m02.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { guideOf } from "../../src/client/types/combo/guide-data.ts";
import {
  type Came,
  cameOf,
  cellOf,
  glidden,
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
  mechanicsOf,
  type State,
} from "../../src/core/types/combo-sim.ts";

const LEVELS = [e01, e02, m01, m02, h01];

/** Each with whether one can get lost in it; the last three are no levels. */
const ROOMS: readonly [name: string, canLose: boolean, data: ComboData][] = [
  ["cr-e01", false, e01.data],
  ["cr-e02", false, e02.data],
  ["cr-m01", true, m01.data as ComboData],
  ["cr-m02", true, m02.data],
  ["cr-h01", true, h01.data],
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
    "soft ground in several places and a fan",
    true,
    {
      ground: ["23002", "30002", "33230", "22313", "13233"],
      items: ["....G", ".....", "W....", "..F.S", "....."],
      soft: [".#...", "....#", ".....", ".#.#.", "....#"],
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

/** Every position, with a play that leads there; none goes on from a won one. */
function reached(game: ComboGame): [State, string][] {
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
  return [...all.values()];
}

/** Those from which a play goes on. */
const positions = (game: ComboGame) =>
  reached(game).filter(([state]) => !game.isWon(state));

/** Those from which nothing can be won any more. */
const lostIn = (game: ComboGame) =>
  positions(game).filter(
    ([state]) => search(game, state, HINT_BUDGET).kind === "none",
  );

/** Presses Hint from `moves` until verify accepts the play. */
function follow(game: ComboGame, moves: string) {
  const hints = createHints(game);
  let now = moves;
  for (let n = 0; n < 60 && !checkRoom(game, now).ok; n++)
    now = hints.next(now).moves;
  return now;
}

describe("the combo levels", () => {
  /** How many mechanics a room has, by its difficulty. */
  const COUNTS: Record<string, number[]> = {
    easy: [2],
    medium: [2, 3],
    hard: [3, 4],
  };

  it.each(LEVELS)("$id: is as large as its difficulty allows", (level) => {
    const data = level.data as ComboData;
    const game = gameOf(hallOf(data));
    expect(COUNTS[level.difficulty]).toContain(mechanicsOf(data).length);
    // More would make the hints slow on a phone.
    expect(reached(game).length).toBeLessThanOrEqual(2_300);
    if (level.difficulty === "easy") expect(lostIn(game)).toEqual([]);
  });
});

describe("combo hints", () => {
  it.each(ROOMS)(
    "%s: win from the start and from lost positions",
    (_name, canLose, data) => {
      expect(levelProblem(data)).toBeUndefined();
      const game = gameOf(hallOf(data));
      const lost = lostIn(game);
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
    const ids = ["arm 0 2", "hub 0", "button 0", "cell 0"];
    expect(taps(e01.data, "1U", ids)).toEqual(["1", "R", "1", undefined]);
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

describe("a glide onto a spring", () => {
  it("counts its cells without the throw", () => {
    const hall = hallOf({ ground: ["300000"], items: ["S..>FW"] });
    const came = cameOf(hall, gameOf(hall).start, "R") as Came;
    expect(came.move.state.at).toBe(4);
    expect(came.move.uses).toEqual(["wind", "spring"]);
    expect(glidden(hall, came)).toBe(3);
  });
});

describe("the combo guide", () => {
  const guides = [undefined, ...ROOMS.map(([, , data]) => data)].map(guideOf);

  it("wins each demo, after one move that is refused", () => {
    for (const { hall, frames } of guides.flatMap((g) => g.lessons)) {
      const game = gameOf(hall);
      const end = frames.at(-1);
      expect(end?.solved).toBe(true);
      expect(checkRoom(game, end?.moves ?? "")).toEqual({ ok: true });
      const refused = frames.filter((f) => f.bump);
      expect(refused).toHaveLength(1);
      for (const f of refused)
        expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.bump);
    }
  });

  it("has two tabs for a level with two mechanics", () => {
    const pairs = ROOMS.filter(([, , data]) => mechanicsOf(data).length === 2);
    expect(pairs.length).toBeGreaterThan(0);
    for (const [, , data] of pairs)
      expect(guideOf(data).lessons).toHaveLength(2);
  });
});
