import { describe, expect, it } from "vitest";
import e01 from "../../levels/wind/wd-e01.json";
import h01 from "../../levels/wind/wd-h01.json";
import h02 from "../../levels/wind/wd-h02.json";
import m01 from "../../levels/wind/wd-m01.json";
import { createHints } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  lessonsOf,
  pictureOf,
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
  nowOf,
  parseCliff,
  type State,
} from "../../src/core/types/wind-sim.ts";

const LEVELS = [
  ["wd-e01", e01],
  ["wd-m01", m01],
  ["wd-h01", h01],
  ["wd-h02", h02],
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
      if (level.difficulty === "easy") expect(lost).toEqual([]);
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
                letterOn(nowOf(cliff, state), state.at, cell) ??
                  adjacentDir(cliff.w, cliff.h, state.at, cell),
              ];
        }),
      );
      for (const m of game.moves(state)) expect(taps).toContain(m.letter);
      // Nothing is ever drawn outside the board's picture.
      expect(heightOf(nowOf(cliff, state), state.at) + 1).toBeLessThanOrEqual(
        topOf(cliff),
      );
    }
  });

  it("flies from where the walker was to where it comes to rest", () => {
    for (const [, level] of LEVELS) {
      const cliff = parseCliff(level.data) as Cliff;
      const game = gameOf(cliff);
      for (const [state] of positions(game).values())
        for (const { letter, state: next, isUse } of game.moves(state)) {
          const [before, after] = [nowOf(cliff, state), nowOf(cliff, next)];
          const stops = stopsOf(before, state.at, letter as "U");
          const isLifted = after.fans.includes(next.at);
          expect(stops !== null).toBe(isUse || isLifted);
          if (!stops) continue;
          const spot = (room: Cliff, cell: number) => ({
            x: cell % cliff.w,
            y: Math.floor(cell / cliff.w),
            z: heightOf(room, cell),
          });
          expect(stops[0]).toEqual(spot(before, state.at));
          expect(stops.at(-1)).toEqual(spot(after, next.at));
          expect(viaOf(stops)).toHaveLength(stops.length - 1);
        }
    }
  });
});

describe("wind guide data", () => {
  const lessons = lessonsOf(true);

  it("wins each demo, after one step that is too high", () => {
    for (const { data, board, frames } of lessons) {
      expect(levelProblem(data)).toBeUndefined();
      const game = gameOf(board);
      const moves = frames.at(-1)?.moves ?? "";
      expect(checkRoom(game, moves)).toEqual({ ok: true });
      const stuck = frames.filter((f) => f.stuck);
      expect(stuck).toHaveLength(1);
      for (const f of stuck)
        expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.stuck);
    }
  });

  it("tells of fans that stand still only where there are some", () => {
    expect(lessonsOf(false)).toHaveLength(1);
    expect(lessonsOf(false)[0]?.board.still).toEqual([]);
    // The demo: the still fan lifts nobody, then the one it left stands still.
    const { board, frames = [] } = lessons[1] ?? {};
    expect(
      frames.some((f) => board?.still.includes(f.state.at) && f.stuck),
    ).toBe(true);
    expect(frames.at(-1)?.moves).toBe("RLLRR");
  });

  it("draws every rule and says it in a few short words", () => {
    for (const rule of lessons.flatMap((l) => l.rules)) {
      const { cliff, state } = pictureOf(rule);
      expect(itemsOf(cliff, state, { dir: "R" }).length).toBeGreaterThan(2);
      if (!/^A higher/.test(rule.text.en)) continue;
      // The picture of the drop has one: the last cell twice.
      const way = glideOf(cliff, state.at, "R");
      expect(way?.at(-1)?.cell).toBe(way?.at(-2)?.cell);
    }
    const texts = lessons.flatMap((l) => [
      l.text,
      ...l.rules.map((r) => r.text),
    ]);
    for (const text of [TURN_BOARD, ...texts])
      expect(checkText(text)).toEqual([]);
  });
});
