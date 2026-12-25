import { describe, expect, it } from "vitest";
import e01 from "../../levels/bubble/bb-e01.json";
import h01 from "../../levels/bubble/bb-h01.json";
import m01 from "../../levels/bubble/bb-m01.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  lessonsOf,
  pictureOf,
  TURN_BOARD,
} from "../../src/client/types/bubble/guide-data.ts";
import {
  besideOf,
  heldBy,
  letterOn,
  liftable,
  pushOf,
} from "../../src/client/types/bubble/logic.ts";
import {
  cellOf,
  itemsOf,
  topOf,
  under,
} from "../../src/client/types/bubble/Shapes.tsx";
import {
  checkRoom,
  HINT_BUDGET,
  topOf as heightOf,
  search,
} from "../../src/core/room.ts";
import {
  gameOf,
  type Loft,
  levelProblem,
  parseLoft,
  type State,
} from "../../src/core/types/bubble-sim.ts";

const LEVELS = [
  ["bb-e01", e01],
  ["bb-m01", m01],
  ["bb-h01", h01],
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
const tapOn = (loft: Loft, state: State, id: string) => {
  const letter = letterOn(loft, state, id);
  if (letter !== undefined) return letter;
  return adjacentDir(loft.w, loft.h, state.at, cellOf(id));
};

describe("bubble levels", () => {
  it.each(LEVELS)(
    "%s: few enough positions, and hints win from anywhere",
    (_id, level) => {
      const game = gameOf(parseLoft(level.data) as Loft);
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

describe("the bubble board", () => {
  it.each(LEVELS)("%s: every legal move has a tap", (_id, level) => {
    const loft = parseLoft(level.data) as Loft;
    const game = gameOf(loft);
    let highest = 0;
    for (const [state] of positions(game).values()) {
      const items = itemsOf(loft, state, "D");
      const below = under(loft, state);
      const taps = new Set(
        items.flatMap(({ id, ghost }) =>
          ghost ? [] : [tapOn(loft, state, id === "walker" ? below : id)],
        ),
      );
      for (const m of game.moves(state)) expect(taps).toContain(m.letter);
      const own = heightOf(loft, state.crates, state.at) + 1;
      highest = Math.max(highest, own, ...state.crates.map((c) => c.z + 1));
    }
    // Nothing is ever drawn outside the board's picture.
    expect(highest).toBeLessThanOrEqual(topOf(loft));
  });

  const ROW = parseLoft({
    ground: ["0000", "0002"],
    items: ["SB.B", "...F"],
  }) as Loft;

  it("pushes the crate beside the walker, and lifts it by its side", () => {
    const { start } = gameOf(ROW);
    expect(letterOn(ROW, start, "crate 0")).toBe("R");
    expect(letterOn(ROW, start, "side 0 1")).toBe("1");
    expect(letterOn(ROW, start, "crate 1")).toBe("2");
    expect(besideOf(ROW, start)).toEqual([0]);
    // The next push would run into the crate at the edge.
    expect(pushOf(ROW, start, 0)).toBe("R");
    expect(pushOf(ROW, stateOf(gameOf(ROW), "R"), 0)).toBeNull();
    expect(liftable(ROW, start)).toEqual([0, 1]);
  });

  it("blows the bubble of a crate too high to step on", () => {
    const state = stateOf(gameOf(ROW), "1");
    expect(letterOn(ROW, state, "crate 0")).toBe("1");
    expect(besideOf(ROW, state)).toEqual([]);
  });

  it("names the crate that is held down", () => {
    const crates = [
      { cell: 1, z: 0 },
      { cell: 1, z: 1 },
      { cell: 3, z: 0 },
    ];
    expect(heldBy(ROW, { at: 0, crates, up: -1 }, 0)).toBe(0);
    expect(liftable(ROW, { at: 0, crates, up: -1 })).toEqual([1, 2]);
    const lifted = [{ cell: 1, z: 1 }, { cell: 1, z: 2 }, crates[2]];
    const state = { at: 0, crates: lifted as State["crates"], up: 0 };
    // The bubble below can't pop, whichever crate asks for a new one.
    expect(heldBy(ROW, state, 0)).toBe(0);
    expect(heldBy(ROW, state, 2)).toBe(0);
  });
});

describe("bubble guide data", () => {
  const LESSONS = [1, 2].flatMap(lessonsOf);

  it("tells about several crates only where there are several", () => {
    const [one, two] = [1, 2].map((n) => lessonsOf(n)[0]?.rules.length ?? 0);
    expect(two).toBe((one ?? 0) + 2);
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

  it("draws every rule and says it in a few short words", () => {
    for (const rule of LESSONS.flatMap(({ rules }) => rules)) {
      const { loft, state } = pictureOf(rule);
      expect(itemsOf(loft, state, rule.dir).length).toBeGreaterThan(3);
    }
    const texts = LESSONS.flatMap(({ text, rules }) => [
      text,
      ...rules.map((r) => r.text),
    ]);
    for (const text of [TURN_BOARD, ...texts])
      expect(checkText(text)).toEqual([]);
  });
});
