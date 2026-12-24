import { describe, expect, it } from "vitest";
import e01 from "../../levels/wheel/wh-e01.json";
import h01 from "../../levels/wheel/wh-h01.json";
import m01 from "../../levels/wheel/wh-m01.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DATA,
  FRAMES,
  MOVES,
  RULES,
  TEXT,
  TURN_BOARD,
} from "../../src/client/types/wheel/guide-data.ts";
import { facingOf, letterOn } from "../../src/client/types/wheel/logic.ts";
import {
  cellOf,
  itemsOf,
  partOf,
  under,
} from "../../src/client/types/wheel/Shapes.tsx";
import { checkRoom } from "../../src/core/room.ts";
import {
  gameOf,
  type Hall,
  levelProblem,
  parseHall,
} from "../../src/core/types/wheel-sim.ts";

const LEVELS = [
  ["wh-e01", e01],
  ["wh-m01", m01],
  ["wh-h01", h01],
] as const;

type Game = ReturnType<typeof gameOf>;

/** Presses Hint from `moves` until verify accepts the play. */
function follow(game: Game, moves: string) {
  const hints = createHints(game);
  let now = moves;
  for (let n = 0; n < 40 && !checkRoom(game, now).ok; n++)
    now = hints.next(now).moves;
  return now;
}

/** Any play of `n` moves, each picked by a fixed rule. */
function stray(game: Game, n: number) {
  let [state, moves] = [game.start, ""];
  for (let i = 0; i < n && !game.isWon(state); i++) {
    const all = game.moves(state);
    const move = all[(i * 7 + 3) % all.length];
    if (!move) break;
    state = move.state;
    moves += move.letter;
  }
  return moves;
}

describe("wheel hints", () => {
  it.each(LEVELS)("%s: win from the start and from a stray", (_id, level) => {
    const game = gameOf(parseHall(level.data) as Hall);
    for (const moves of ["", stray(game, 5), stray(game, 30)])
      expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
  });
});

describe("the walker on a turntable", () => {
  it.each(LEVELS)("%s: stands on what is drawn under it", (_id, level) => {
    const hall = parseHall(level.data) as Hall;
    const game = gameOf(hall);
    const moves = follow(game, "");
    for (let n = 0; n <= moves.length; n++) {
      const state = stateOf(game, moves.slice(0, n));
      const id = under(hall, state);
      const items = itemsOf(hall, state, "D");
      const floor = items.find((i) => i.id === id);
      const walker = items.at(-1);
      expect(floor?.box.z1).toBe(walker?.box.z0);
      if (!id.startsWith("hub")) expect(cellOf(hall, state, id)).toBe(state.at);
      expect(walker?.turn?.id).toBe(floor?.turn?.id);
    }
  });

  it("looks round with its floor, and an undo turns it back", () => {
    expect(facingOf(BOARD, "L")).toBe("L");
    expect(facingOf(BOARD, "LD")).toBe("D");
    expect(facingOf(BOARD, "LD1")).toBe("L");
    expect(facingOf(BOARD, "LD11")).toBe("U");
    // Off the turntable it stays.
    expect(facingOf(BOARD, "L1")).toBe("L");
  });
});

describe("a tap on a turntable", () => {
  it("steps onto the arm beside the walker, and turns it otherwise", () => {
    const start = stateOf(gameOf(BOARD), "L");
    const tap = (state: typeof start, id: string) =>
      letterOn(BOARD, state, partOf(id)?.n ?? -1, cellOf(BOARD, state, id));
    expect(tap(start, "arm 0 0")).toBe("D");
    for (const id of ["arm 0 3", "hub 0", "plate 0", "well 0"])
      expect(tap(start, id)).toBe("1");
    const on = stateOf(gameOf(BOARD), "LD");
    expect(tap(on, "arm 0 0")).toBe("1");
    expect(tap(on, "hub 0")).toBe("1");
    expect(partOf("cell 2")).toBeNull();
  });
});

describe("wheel guide data", () => {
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
