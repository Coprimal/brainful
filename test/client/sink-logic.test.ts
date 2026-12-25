import { describe, expect, it } from "vitest";
import e01 from "../../levels/sink/sk-e01.json";
import h01 from "../../levels/sink/sk-h01.json";
import m01 from "../../levels/sink/sk-m01.json";
import { hiddenOf } from "../../src/client/board/IsoPicture.tsx";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DATA,
  FRAMES,
  MOVES,
  RULES,
  TEXT,
  TURN_BOARD,
} from "../../src/client/types/sink/guide-data.ts";
import { sankTo } from "../../src/client/types/sink/logic.ts";
import {
  cellOf,
  itemsOf,
  topOf,
  under,
} from "../../src/client/types/sink/Shapes.tsx";
import { HOME_ANGLE } from "../../src/core/iso.ts";
import { checkRoom, HINT_BUDGET, search } from "../../src/core/room.ts";
import {
  type Ground,
  gameOf,
  levelProblem,
  parseGround,
  type State,
} from "../../src/core/types/sink-sim.ts";

const LEVELS = [
  ["sk-e01", e01],
  ["sk-m01", m01],
  ["sk-h01", h01],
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

describe("sink levels", () => {
  it.each(LEVELS)(
    "%s: few enough positions for the hints and the dead ends",
    (_id, level) => {
      const game = gameOf(parseGround(level.data) as Ground);
      expect(positions(game).size).toBeLessThan(HINT_BUDGET);
    },
  );

  it.each(LEVELS)(
    "%s: hints win from the start and from a dead end",
    (_id, level) => {
      const game = gameOf(parseGround(level.data) as Ground);
      expect(checkRoom(game, follow(game, ""))).toEqual({ ok: true });
      // Up to five lost positions, from all over the game.
      const all = [...positions(game).values()];
      const step = Math.ceil(all.length / 450);
      const lost: string[] = [];
      for (let i = 0; i < all.length && lost.length < 5; i += step) {
        const [state, moves] = all[i] as [State, string];
        if (search(game, state, HINT_BUDGET).kind === "none") lost.push(moves);
      }
      expect(lost.length).toBeGreaterThan(0);
      for (const moves of lost)
        expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
    },
  );
});

describe("the soft ground", () => {
  it.each(LEVELS)("%s: every legal step has a tap", (_id, level) => {
    const room = parseGround(level.data) as Ground;
    const game = gameOf(room);
    for (const [state] of positions(game).values()) {
      const floor = itemsOf(room, state, "D").find(
        (i) => i.id === under(state),
      );
      expect(floor?.box.z1).toBe(state.high[state.at]);
      for (const m of game.moves(state))
        expect(
          adjacentDir(room.w, room.h, state.at, cellOf(under(m.state))),
        ).toBe(m.letter);
    }
  });

  it("shows the walker through the blocks only where they hide it", () => {
    const room = parseGround(h01.data) as Ground;
    const game = gameOf(room);
    const view = { w: room.w, h: room.h, top: topOf(room), angle: HOME_ANGLE };
    const hidden = (moves: string) =>
      hiddenOf(view, itemsOf(room, stateOf(game, moves), "D"));
    expect(hidden("")).toEqual([]);
    expect(hidden("R")).toEqual(["walker"]);
  });

  it("tells which height the cell left is at, only when it sank", () => {
    const game = gameOf(BOARD);
    const at = (moves: string) => stateOf(game, moves);
    expect(sankTo(at("R"), at(""))).toBeNull();
    expect(sankTo(at("RD"), at("R"))).toBe(1);
    expect(sankTo(at("RDU"), at("RD"))).toBeNull();
    expect(sankTo(at(""), null)).toBeNull();
  });
});

describe("sink guide data", () => {
  it("is a legal play that wins, after one step that can't be made", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    const game = gameOf(BOARD);
    expect(checkRoom(game, MOVES)).toEqual({ ok: true });
    const wrong = FRAMES.filter((f) => f.lean);
    expect(wrong).toHaveLength(1);
    for (const f of wrong)
      expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.lean);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, TURN_BOARD, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
