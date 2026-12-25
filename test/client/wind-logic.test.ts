import { describe, expect, it } from "vitest";
import e01 from "../../levels/wind/wd-e01.json";
import h01 from "../../levels/wind/wd-h01.json";
import m01 from "../../levels/wind/wd-m01.json";
import { createHints } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DATA,
  FRAMES,
  MOVES,
  pictureOf,
  RULES,
  TEXT,
  TURN_BOARD,
} from "../../src/client/types/wind/guide-data.ts";
import { letterOn, stopsOf, viaOf } from "../../src/client/types/wind/logic.ts";
import { cellOf, itemsOf, topOf } from "../../src/client/types/wind/Shapes.tsx";
import { checkRoom, HINT_BUDGET, search } from "../../src/core/room.ts";
import {
  type Cliff,
  gameOf,
  glideOf,
  heightOf,
  levelProblem,
  parseCliff,
  type State,
} from "../../src/core/types/wind-sim.ts";

const LEVELS = [
  ["wd-e01", e01],
  ["wd-m01", m01],
  ["wd-h01", h01],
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
  for (let n = 0; n < 60 && !checkRoom(game, now).ok; n++)
    now = hints.next(now).moves;
  return now;
}

describe("wind levels", () => {
  it.each(LEVELS)(
    "%s: few enough positions, and hints win from anywhere",
    (_id, level) => {
      const game = gameOf(parseCliff(level.data) as Cliff);
      const all = [...positions(game).values()];
      expect(all.length).toBeLessThan(HINT_BUDGET);
      expect(checkRoom(game, follow(game, ""))).toEqual({ ok: true });
      const lost = all.filter(
        ([state]) => search(game, state, HINT_BUDGET).kind === "none",
      );
      // The easy and the medium one can't be lost.
      expect(lost.length > 0).toBe(level.difficulty === "hard");
      for (const [, moves] of lost.slice(0, 5))
        expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
    },
  );
});

describe("the wind board", () => {
  it.each(LEVELS)("%s: every legal move has a tap", (_id, level) => {
    const cliff = parseCliff(level.data) as Cliff;
    const game = gameOf(cliff);
    for (const [state] of positions(game).values()) {
      const items = itemsOf(cliff, state, { dir: "D" });
      const taps = new Set(
        items.flatMap(({ id, ghost }) => {
          const cell = ghost ? -1 : cellOf(id);
          return cell < 0
            ? []
            : [
                letterOn(cliff, state.at, cell) ??
                  adjacentDir(cliff.w, cliff.h, state.at, cell),
              ];
        }),
      );
      for (const m of game.moves(state)) expect(taps).toContain(m.letter);
      // Nothing is ever drawn outside the board's picture.
      expect(heightOf(cliff, state.at) + 1).toBeLessThanOrEqual(topOf(cliff));
    }
  });

  it("flies from where the walker was to where it comes to rest", () => {
    for (const [, level] of LEVELS) {
      const cliff = parseCliff(level.data) as Cliff;
      const game = gameOf(cliff);
      for (const [state] of positions(game).values())
        for (const { letter, state: next, isUse } of game.moves(state)) {
          const stops = stopsOf(cliff, state.at, letter as "U");
          const isLifted = cliff.fans.includes(next.at);
          expect(stops !== null).toBe(isUse || isLifted);
          if (!stops) continue;
          const spot = (cell: number) => ({
            x: cell % cliff.w,
            y: Math.floor(cell / cliff.w),
            z: heightOf(cliff, cell),
          });
          expect(stops[0]).toEqual(spot(state.at));
          expect(stops.at(-1)).toEqual(spot(next.at));
          expect(viaOf(stops)).toHaveLength(stops.length - 1);
        }
    }
  });
});

describe("wind guide data", () => {
  it("is a legal play that wins, after one step that is too high", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    const game = gameOf(BOARD);
    expect(checkRoom(game, MOVES)).toEqual({ ok: true });
    const stuck = FRAMES.filter((f) => f.stuck);
    expect(stuck).toHaveLength(1);
    for (const f of stuck)
      expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.stuck);
  });

  it("draws every rule and says it in a few short words", () => {
    for (const rule of RULES) {
      const { cliff, state } = pictureOf(rule);
      expect(itemsOf(cliff, state, { dir: "R" }).length).toBeGreaterThan(3);
      if (!/^A higher/.test(rule.text.en)) continue;
      // The picture of the drop has one: the last cell twice.
      const way = glideOf(cliff, state.at, "R");
      expect(way?.at(-1)?.cell).toBe(way?.at(-2)?.cell);
    }
    for (const text of [TEXT, TURN_BOARD, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
