import { describe, expect, it } from "vitest";
import e01 from "../../levels/magnet/mg-e01.json";
import h01 from "../../levels/magnet/mg-h01.json";
import m01 from "../../levels/magnet/mg-m01.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  lessonsOf,
  TURN_BOARD,
} from "../../src/client/types/magnet/guide-data.ts";
import { flightOf, letterOn } from "../../src/client/types/magnet/logic.ts";
import {
  cellOf,
  itemsOf,
  under,
} from "../../src/client/types/magnet/Shapes.tsx";
import { checkRoom, HINT_BUDGET, moveOf, search } from "../../src/core/room.ts";
import {
  gameOf,
  type Hall,
  levelProblem,
  parseHall,
  type State,
} from "../../src/core/types/magnet-sim.ts";

const LEVELS = [
  ["mg-e01", e01],
  ["mg-m01", m01],
  ["mg-h01", h01],
] as const;

type Game = ReturnType<typeof gameOf>;

/** Every position that can come up, each with a play that leads there. */
function positions(game: Game): Map<string | number, [State, string]> {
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
  return all;
}

/** Presses Hint from `moves` until verify accepts the play. */
function follow(game: Game, moves: string) {
  const hints = createHints(game);
  let now = moves;
  for (let n = 0; n < 40 && !checkRoom(game, now).ok; n++)
    now = hints.next(now).moves;
  return now;
}

/** The move of a tap, as RoomBoard has it. */
const tapOn = (hall: Hall, state: State, id: string) => {
  const letter = letterOn(hall, state, id);
  return letter === undefined
    ? adjacentDir(hall.w, hall.h, state.at, cellOf(id))
    : letter;
};

describe("magnet levels", () => {
  it.each(LEVELS)(
    "%s: few enough positions, and hints win from anywhere",
    (_id, level) => {
      const game = gameOf(parseHall(level.data) as Hall);
      const all = [...positions(game).values()];
      expect(all.length).toBeLessThan(HINT_BUDGET);
      expect(checkRoom(game, follow(game, ""))).toEqual({ ok: true });
      // Up to five lost positions, from all over the game.
      const step = Math.ceil(all.length / 450);
      const lost: string[] = [];
      for (let i = 0; i < all.length && lost.length < 5; i += step) {
        const [state, moves] = all[i] as [State, string];
        if (search(game, state, HINT_BUDGET).kind === "none") lost.push(moves);
      }
      if (level.difficulty !== "easy") expect(lost).toHaveLength(5);
      for (const moves of lost)
        expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
    },
  );
});

describe("the magnet board", () => {
  it.each(LEVELS)("%s: every legal move has a tap", (_id, level) => {
    const hall = parseHall(level.data) as Hall;
    const game = gameOf(hall);
    for (const [state] of positions(game).values()) {
      const items = itemsOf(hall, state, "D");
      const taps = new Set(
        items.flatMap(({ id, ghost }) =>
          ghost || id === "walker" ? [] : [tapOn(hall, state, id)],
        ),
      );
      for (const m of game.moves(state)) expect(taps).toContain(m.letter);
    }
  });

  it("climbs the block beside the walker, and sends it by its arrows", () => {
    const hall = parseHall({
      ground: ["0000", "0002"],
      items: ["S-..", "...F"],
    }) as Hall;
    const { start } = gameOf(hall);
    expect(letterOn(hall, start, "block 0")).toBe("R");
    expect(letterOn(hall, start, "fly r 0")).toBe("r");
    expect(under(hall, stateOf(gameOf(hall), "R"))).toBe("block 0");
  });

  it("sends a block by the cells below its arrows, never for a step", () => {
    const hall = parseHall({
      ground: ["00000", "00002"],
      items: ["+..S-", "....F"],
    }) as Hall;
    const { start } = gameOf(hall);
    expect(letterOn(hall, start, "cell 1")).toBe("l");
    expect(letterOn(hall, start, "cell 2")).toBeUndefined();
    expect(letterOn(hall, start, "cell 6")).toBeUndefined();
    const push = parseHall({
      ground: ["0000", "0002"],
      items: ["S-..", "...F"],
    }) as Hall;
    expect(letterOn(push, gameOf(push).start, "cell 3")).toBe("r");
  });

  it("takes the nearest block of two in a row, not the one behind", () => {
    const hall = parseHall({
      ground: ["00000", "00002"],
      items: ["+.-.S", "....F"],
    }) as Hall;
    const { start } = gameOf(hall);
    expect(letterOn(hall, start, "block 1")).toBe("l");
    expect(letterOn(hall, start, "block 0")).toBe("!0");
    expect(moveOf(gameOf(hall), start, "!0")).toBeUndefined();
  });

  it("flies level first, then down", () => {
    const hall = parseHall({
      ground: ["1001", "0002"],
      items: ["+..S", "...F"],
    }) as Hall;
    const game = gameOf(hall);
    expect(flightOf(hall, stateOf(game, "l"), game.start)).toEqual({
      n: 0,
      via: [
        { x: -2, y: 0, z: 1 },
        { x: 0, y: 0, z: 1 },
      ],
    });
  });
});

describe("magnet guide data", () => {
  const LESSONS = [[true], [false], [true, false]].flatMap(lessonsOf);

  it("has a tab per kind of block in the level", () => {
    const names = (kinds: boolean[]) =>
      lessonsOf(kinds).map(({ name }) => name.en);
    expect(names([true])).toEqual(["Pull"]);
    expect(names([false, false])).toEqual(["Push away"]);
    expect(names([false, true])).toEqual(["Pull", "Push away"]);
  });

  it("is a legal play that wins, after one tap that does nothing", () => {
    for (const { data, board, frames } of LESSONS) {
      expect(levelProblem(data)).toBeUndefined();
      const game = gameOf(board);
      expect(checkRoom(game, frames.at(-1)?.moves ?? "")).toEqual({ ok: true });
      const stuck = frames.filter((f) => f.stuck);
      expect(stuck).toHaveLength(1);
      for (const f of stuck)
        expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.stuck);
    }
  });

  it("says it in a few short words", () => {
    const texts = LESSONS.flatMap(({ text, rules }) => [
      text,
      ...rules.map((r) => r.text),
    ]);
    for (const text of [TURN_BOARD, ...texts])
      expect(checkText(text)).toEqual([]);
  });
});
