import { describe, expect, it } from "vitest";
import e01 from "../../levels/rewind/rw-e01.json";
import h01 from "../../levels/rewind/rw-h01.json";
import m01 from "../../levels/rewind/rw-m01.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { adjacentDir } from "../../src/client/board/steps.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  lessonsOf,
  pictureOf,
  TURN_BOARD,
} from "../../src/client/types/rewind/guide-data.ts";
import {
  type Back,
  backOf,
  letterOn,
  pushOf,
  stayOf,
  viaOf,
} from "../../src/client/types/rewind/logic.ts";
import {
  cellOf,
  itemsOf,
  topOf,
  under,
} from "../../src/client/types/rewind/Shapes.tsx";
import {
  checkRoom,
  HINT_BUDGET,
  topOf as heightOf,
  search,
} from "../../src/core/room.ts";
import {
  type Crate,
  gameOf,
  levelProblem,
  parseYard,
  type State,
  type Yard,
} from "../../src/core/types/rewind-sim.ts";

const LEVELS = [
  ["rw-e01", e01],
  ["rw-m01", m01],
  ["rw-h01", h01],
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
const tapOn = (yard: Yard, state: State, id: string) => {
  const letter = letterOn(yard, state, id);
  if (letter !== undefined) return letter;
  return adjacentDir(yard.w, yard.h, state.at, cellOf(id));
};

describe("rewind levels", () => {
  it.each(LEVELS)(
    "%s: few enough positions, and hints win from anywhere",
    (_id, level) => {
      const game = gameOf(parseYard(level.data) as Yard);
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

describe("the rewind board", () => {
  it.each(LEVELS)("%s: every legal move has a tap", (_id, level) => {
    const yard = parseYard(level.data) as Yard;
    const game = gameOf(yard);
    let highest = 0;
    for (const [state] of positions(game).values()) {
      const items = itemsOf(yard, state, "D");
      const below = under(yard, state);
      const taps = new Set(
        items.flatMap(({ id, ghost }) =>
          ghost ? [] : [tapOn(yard, state, id === "walker" ? below : id)],
        ),
      );
      for (const m of game.moves(state)) expect(taps).toContain(m.letter);
      const own = heightOf(yard, state.crates, state.at) + 1;
      highest = Math.max(highest, own, ...state.crates.map((c) => c.z + 1));
    }
    // Nothing is ever drawn outside the board's picture.
    expect(highest).toBeLessThanOrEqual(topOf(yard));
  });

  const ROW = parseYard({
    ground: ["0000", "0002"],
    items: ["SB..", "...F"],
  }) as Yard;
  const played = (moves: string) => stateOf(gameOf(ROW), moves);

  it("steps onto what is beside the walker, and sends it back by its side", () => {
    // Just pushed: the walker stands in the old place, so nothing goes back.
    expect(letterOn(ROW, played("R"), "crate 0")).toBe("R");
    expect(pushOf(ROW, played("R"), 0)).toBe("R");
    expect(stayOf(ROW, played("R"), 0)).toBe("taken");
    // At the edge it is climbed, no longer pushed.
    expect(pushOf(ROW, played("RR"), 0)).toBeNull();
    // On top of it: a tap on it goes back, one on the copy is a step down.
    expect(letterOn(ROW, played("RRR"), "crate 0")).toBe("1");
    expect(letterOn(ROW, played("RRR"), "copy 0 2")).toBe("L");
    expect(letterOn(ROW, played("RRR"), "side 0 copy 1")).toBe("1");
    // From afar both send it back.
    expect(letterOn(ROW, played("RRLL"), "copy 0 2")).toBe("1");
    expect(letterOn(ROW, played("RRLL"), "crate 0")).toBe("1");
    expect(stayOf(ROW, played(""), 0)).toBe("new");
  });

  it("goes back up first, then over, from where it was", () => {
    const yard = parseYard({
      ground: ["1100", "0002"],
      items: ["SB..", "...F"],
    }) as Yard;
    const before = stateOf(gameOf(yard), "RL");
    const now = stateOf(gameOf(yard), "RL1");
    const back = backOf("RL1", before);
    expect(back).toMatchObject({ n: 0, from: { cell: 2, z: 0 } });
    expect(viaOf(yard.w, back as Back, now.crates[0] as Crate)).toEqual([
      { x: 1, y: 0, z: -1 },
      { x: 1, y: 0, z: 0 },
    ]);
    expect(backOf("RL", stateOf(gameOf(yard), "R"))).toBeNull();
  });
});

describe("rewind guide data", () => {
  const LESSONS = [1, 2].flatMap(lessonsOf);

  it("tells about several crates only where there are several", () => {
    const [one, two] = [1, 2].map((n) => lessonsOf(n)[0]?.rules.length ?? 0);
    expect(two).toBe((one ?? 0) + 1);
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
      const { yard, state } = pictureOf(rule);
      expect(itemsOf(yard, state, rule.dir).length).toBeGreaterThan(3);
    }
    // The crate that is held is drawn so: with another one on it.
    const held = lessonsOf(2)[0]?.rules.map((rule) => {
      const { yard, state } = pictureOf(rule);
      return stayOf(yard, state, 0);
    });
    expect(held?.at(-1)).toBe("held");
    const texts = LESSONS.flatMap(({ text, rules }) => [
      text,
      ...rules.map((r) => r.text),
    ]);
    for (const text of [TURN_BOARD, ...texts])
      expect(checkText(text)).toEqual([]);
  });
});
