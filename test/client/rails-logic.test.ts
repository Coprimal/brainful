import { describe, expect, it } from "vitest";
import e01 from "../../levels/rails/rl-e01.json";
import h01 from "../../levels/rails/rl-h01.json";
import h02 from "../../levels/rails/rl-h02.json";
import m01 from "../../levels/rails/rl-m01.json";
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
} from "../../src/client/types/rails/guide-data.ts";
import {
  facingOf,
  letterOn,
  wayOf,
} from "../../src/client/types/rails/logic.ts";
import {
  cellOf,
  itemsOf,
  under,
} from "../../src/client/types/rails/Shapes.tsx";
import { checkRoom, search } from "../../src/core/room.ts";
import {
  gameOf,
  levelProblem,
  parseYard,
  type Yard,
} from "../../src/core/types/rails-sim.ts";

const LEVELS = [
  ["rl-e01", e01],
  ["rl-m01", m01],
  ["rl-h01", h01],
  ["rl-h02", h02],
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

describe("rails hints", () => {
  it.each(LEVELS)("%s: win from the start and from a stray", (_id, level) => {
    const game = gameOf(parseYard(level.data) as Yard);
    for (const moves of ["", stray(game, 5), stray(game, 30)])
      expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
  });

  it("win from where there was no way on", () => {
    const game = gameOf(parseYard(h01.data) as Yard);
    // Down on the low floor: every block is out of reach.
    const lost = "RR";
    expect(search(game, stateOf(game, lost), 60_000).kind).toBe("none");
    expect(createHints(game).lostFrom(lost)).toBe(lost);
    expect(checkRoom(game, follow(game, lost))).toEqual({ ok: true });
  });
});

describe("the walker on a block", () => {
  it.each(LEVELS)("%s: rides on what is drawn under it", (_id, level) => {
    const yard = parseYard(level.data) as Yard;
    const game = gameOf(yard);
    const moves = follow(game, "");
    for (let n = 0; n <= moves.length; n++) {
      const state = stateOf(game, moves.slice(0, n));
      const id = under(yard, state);
      const items = itemsOf(yard, state, "D");
      const floor = items.find((i) => i.id === id);
      const walker = items.at(-1);
      expect(floor?.box.z1).toBe(walker?.box.z0);
      expect(walker?.via).toEqual(floor?.via);
      if (id.startsWith("cell")) expect(cellOf(id)).toBe(state.at);
    }
  });

  it("comes from the other end of the rail, both ways", () => {
    // The clock takes a piece along `via` only from exactly there.
    expect(wayOf(BOARD, 0, false)).toEqual({ x: 0, y: -2, z: 0 });
    expect(wayOf(BOARD, 0, true)).toMatchObject({ y: 2 });
    const block = (moves: string) =>
      itemsOf(BOARD, stateOf(gameOf(BOARD), moves), "D").find(
        (i) => i.id === "block 0",
      );
    const [here, there] = [block("DD"), block("DD1")];
    expect(there?.via).toMatchObject([
      { y: (here?.box.y0 ?? 0) - (there?.box.y0 ?? 0) },
    ]);
  });

  it("keeps looking the way of its last step", () => {
    expect(facingOf("")).toBe("D");
    expect(facingOf("L12")).toBe("L");
  });
});

describe("a tap", () => {
  const at = (moves: string) => stateOf(gameOf(BOARD), moves);

  it("steps onto a block beside the walker, and sends any other", () => {
    expect(letterOn(BOARD, at(""), "block 0")).toBe("1");
    expect(letterOn(BOARD, at("D"), "block 0")).toBe("D");
    expect(letterOn(BOARD, at("DD"), "block 0")).toBe("1");
    expect(letterOn(BOARD, at(""), "cell 3")).toBeUndefined();
    // The block can't start from beside the walker here: its rail takes no tap.
    const sends = (moves: string) =>
      itemsOf(BOARD, at(moves), "D").filter((i) => i.id.startsWith("send"));
    expect([sends(""), sends("D"), sends("DD")].map((s) => s.length)).toEqual([
      0, 0, 0,
    ]);
    expect([cellOf("cell 3"), cellOf("gem 7"), cellOf("block 2")]).toEqual([
      3, 7, -1,
    ]);
  });

  it("sends a block beside the walker that is too high to climb", () => {
    const yard = parseYard({
      ground: ["003"],
      items: ["S.F"],
      rails: [{ x: 1, y: 0, z: 0, dir: "^", len: 2 }],
    }) as Yard;
    const { start } = gameOf(yard);
    expect(letterOn(yard, start, "block 0")).toBe("R");
    expect(letterOn(yard, { ...start, gone: [true] }, "block 0")).toBe("1");
  });

  it.each(LEVELS)("%s: does every move, without a key", (_id, level) => {
    const yard = parseYard(level.data) as Yard;
    const game = gameOf(yard);
    const all = [game.start];
    const had = new Set(all.map(game.key));
    for (const s of all) {
      const ids = itemsOf(yard, s, "D").flatMap((i) => (i.ghost ? [] : i.id));
      const sent = ids.map((id) => letterOn(yard, s, id));
      for (const { letter, state, isUse } of game.moves(s)) {
        if (isUse) expect(sent).toContain(letter);
        if (had.has(game.key(state))) continue;
        had.add(game.key(state));
        all.push(state);
      }
    }
  });
});

describe("rails guide data", () => {
  it("is a legal play that wins, after one tap that moves nothing", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    const game = gameOf(BOARD);
    expect(checkRoom(game, MOVES)).toEqual({ ok: true });
    const wrong = FRAMES.filter((f) => f.bump);
    expect(wrong).toHaveLength(1);
    for (const f of wrong)
      expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.bump);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, TURN_BOARD, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
