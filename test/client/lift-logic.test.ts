import { describe, expect, it } from "vitest";
import e01 from "../../levels/lift/lf-e01.json";
import h01 from "../../levels/lift/lf-h01.json";
import m01 from "../../levels/lift/lf-m01.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  lessonsOf,
  pictureOf,
  TURN_BOARD,
} from "../../src/client/types/lift/guide-data.ts";
import {
  changesOf,
  pushedOf,
  pushOf,
} from "../../src/client/types/lift/logic.ts";
import {
  cellOf,
  itemsOf,
  topOf,
  under,
} from "../../src/client/types/lift/Shapes.tsx";
import { checkRoom, HINT_BUDGET, search } from "../../src/core/room.ts";
import {
  gameOf,
  type Hall,
  heightIn,
  parseHall,
  type State,
} from "../../src/core/types/lift-sim.ts";

const LEVELS = [
  ["lf-e01", e01],
  ["lf-m01", m01],
  ["lf-h01", h01],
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

/** The move of a tap, as RoomBoard has it. */
const tapOn = (hall: Hall, state: State, id: string) =>
  adjacentDir(hall.w, hall.h, state.at, cellOf(state, id));

describe("lift levels", () => {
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
      if (level.difficulty === "hard") expect(lost).toHaveLength(5);
      for (const moves of lost)
        expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
    },
  );
});

describe("the lift board", () => {
  it.each(LEVELS)("%s: every legal move has a tap", (_id, level) => {
    const hall = parseHall(level.data) as Hall;
    const game = gameOf(hall);
    let highest = 0;
    for (const [state] of positions(game).values()) {
      const items = itemsOf(hall, state, "D");
      const below = under(hall, state);
      const taps = new Set(
        items.flatMap(({ id, ghost }) =>
          ghost ? [] : [tapOn(hall, state, id === "walker" ? below : id)],
        ),
      );
      for (const m of game.moves(state)) expect(taps).toContain(m.letter);
      const own = heightIn(hall, state, state.at) + 1;
      highest = Math.max(highest, own, ...state.crates.map((c) => c.z + 1));
    }
    // Nothing is ever drawn outside the board's picture.
    expect(highest).toBeLessThanOrEqual(topOf(hall));
  });

  it("shows a push, what a step did, and the lifts after it", () => {
    const hall = parseHall({
      ground: ["0002", "0000"],
      items: ["..PF", "pB.S"],
      up: 1,
    }) as Hall;
    const played = (moves: string) => stateOf(gameOf(hall), moves);
    expect(pushOf(hall, played("L"), 0)).toBe("L");
    const [before, now] = [played("L"), played("LL")];
    // On the plate at the edge it can only be climbed.
    expect(pushOf(hall, now, 0)).toBeNull();
    expect(pushedOf(now, before)).toBe(0);
    expect(pushedOf(before, played(""))).toBe(-1);
    expect(changesOf(hall, now, before)).toEqual([{ color: "p", isUp: true }]);
    expect(changesOf(hall, before, played(""))).toEqual([]);
    const lift = itemsOf(hall, now, "LL", { before }).filter((i) => i.late);
    expect(lift.map(({ id, late }) => [id, late])).toEqual([
      ["post 2", 1],
      ["lift 2", 1],
    ]);
  });
});

describe("lift guide data", () => {
  const LESSONS = [1, 2].flatMap((n) => lessonsOf(n, n));

  it("tells about two colors and two steps only where they are", () => {
    const [one, two] = [1, 2].map((n) => lessonsOf(n, n)[0]?.rules.length ?? 0);
    expect(two).toBe((one ?? 0) + 2);
  });

  it("is a legal play that wins, after one tap that does nothing", () => {
    for (const { board, frames } of LESSONS) {
      const game = gameOf(board);
      expect(checkRoom(game, frames.at(-1)?.moves ?? "")).toEqual({ ok: true });
      const stuck = frames.filter((f) => f.stuck);
      expect(stuck).toHaveLength(1);
      for (const f of stuck)
        expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.stuck);
    }
  });

  it("draws every rule and says it in a few short words", () => {
    for (const rule of LESSONS.flatMap(({ rules }) => rules)) {
      const { hall, state } = pictureOf(rule);
      expect(itemsOf(hall, state, rule.dir).length).toBeGreaterThan(3);
    }
    const texts = LESSONS.flatMap(({ text, rules }) => [
      text,
      ...rules.map((r) => r.text),
    ]);
    for (const text of [TURN_BOARD, ...texts])
      expect(checkText(text)).toEqual([]);
  });
});
