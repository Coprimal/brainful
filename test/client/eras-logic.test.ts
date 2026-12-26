import { describe, expect, it } from "vitest";
import e01 from "../../levels/eras/er-e01.json";
import h01 from "../../levels/eras/er-h01.json";
import m01 from "../../levels/eras/er-m01.json";
import { createHints } from "../../src/client/board/room.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  CRATES,
  DEMO,
  LIMITS,
  type Picture,
  pictureOf,
  rulesOf,
  SHOTS,
  SHOWN,
  TEXT,
} from "../../src/client/types/eras/guide-data.ts";
import { letterOfTap } from "../../src/client/types/eras/logic.ts";
import {
  checkRoom,
  HINT_BUDGET,
  replayRoom,
  search,
} from "../../src/core/room.ts";
import { verify } from "../../src/core/types/eras.ts";
import {
  gameOf,
  isBlocked,
  isTree,
  levelProblem,
  type Place,
  parsePlace,
  type State,
} from "../../src/core/types/eras-sim.ts";

const LEVELS = [
  ["er-e01", e01],
  ["er-m01", m01],
  ["er-h01", h01],
] as const;

type Game = ReturnType<typeof gameOf>;
type Json = (typeof LEVELS)[number][1];

const isWon = (level: Json, moves: string) =>
  verify(level as Parameters<typeof verify>[0], { moves }).ok;

/** Every position that can come up, each with a play that leads there. */
function positions(game: Game): [State, string][] {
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

/** Presses Hint from `moves` until verify accepts the play. */
function follow(level: Json, game: Game, moves: string) {
  const hints = createHints(game);
  let now = moves;
  for (let n = 0; n < 60 && !isWon(level, now); n++)
    now = hints.next(now).moves;
  return now;
}

describe("the eras board", () => {
  it.each(LEVELS)("%s: hints win from anywhere", (_id, level) => {
    const game = gameOf(parsePlace(level.data) as Place);
    expect(isWon(level, follow(level, game, ""))).toBe(true);
    // Up to five lost positions, from all over the game.
    const all = positions(game);
    const step = Math.ceil(all.length / 450);
    const lost: string[] = [];
    for (let i = 0; i < all.length && lost.length < 5; i += step) {
      const [state, moves] = all[i] as [State, string];
      if (search(game, state, HINT_BUDGET).kind === "none") lost.push(moves);
    }
    if (level.difficulty !== "easy") expect(lost).toHaveLength(5);
    for (const moves of lost)
      expect(isWon(level, follow(level, game, moves))).toBe(true);
  });

  it.each(LEVELS)("%s: every legal move has a tap", (_id, level) => {
    const place = parsePlace(level.data) as Place;
    const game = gameOf(place);
    for (const [state] of positions(game)) {
      const taps = new Set(
        place.cells.flatMap((_, cell) => [
          letterOfTap(place, state, "then", cell),
          letterOfTap(place, state, "now", cell),
        ]),
      );
      for (const m of game.moves(state)) expect(taps).toContain(m.letter);
    }
  });
});

describe("eras guide data", () => {
  const RULES = rulesOf(undefined);
  const only = (of?: string) => RULES.filter((r) => r.of === of);

  it("is a legal play that wins, after one tap that does nothing", () => {
    expect(levelProblem(DEMO)).toBeUndefined();
    const game = gameOf(BOARD);
    expect(checkRoom(game, SHOTS.at(-1)?.moves ?? "")).toEqual({ ok: true });
    const stuck = SHOTS.filter((f) => f.stuck);
    expect(stuck).toHaveLength(1);
    for (const f of stuck)
      expect(game.moves(f.state).map((m) => m.letter)).not.toContain(f.stuck);
  });

  it("has the hand press the cell and the board of each move", () => {
    const presses = SHOTS.flatMap((f, n) =>
      f.isDown ? [[f, SHOTS[n + 1]] as const] : [],
    );
    expect(presses).toHaveLength(6);
    for (const [down, next] of presses) {
      const letter = next?.stuck ?? next?.moves.at(-1);
      expect(letterOfTap(BOARD, down.state, down.on, down.tap)).toBe(letter);
      expect([next?.on, next?.tap]).toEqual([down.on, down.tap]);
    }
  });

  it("tells of saplings and ruins only where there are some", () => {
    const has = (row: string) => rulesOf({ rows: [row] }).map((r) => r.of);
    expect(has("SBF")).not.toContain("t");
    expect(has("SBF")).not.toContain("r");
    expect(has("SBtF")).toContain("t");
    expect(has("SBtF")).not.toContain("r");
    expect(has("SBrF")).toContain("r");
    expect(rulesOf({ rows: ["SBtrF"] })).toEqual(RULES);
  });

  it("draws positions of the core that show what the rule says", () => {
    const legal = ({ row, moves }: Picture) =>
      replayRoom(gameOf(pictureOf({ row, moves }).place), moves).isLegal;
    for (const picture of [...RULES, ...LIMITS])
      expect(legal(picture)).toBe(true);
    for (const { row, from } of RULES)
      expect(from + SHOWN).toBeLessThanOrEqual(row.length);
    for (const limit of LIMITS) {
      const { place, state } = pictureOf(limit);
      const can = gameOf(place)
        .moves(state)
        .map((m) => m.letter);
      if (limit.refused) expect(can).not.toContain(limit.refused);
    }

    const [jumped, pushedNow, pushedThen] = only().map(
      (r) => pictureOf(r).state,
    );
    expect(jumped?.era).toBe("then");
    expect(pushedNow?.now).not.toEqual(pushedNow?.then);
    expect(pushedThen?.now).toEqual(pushedThen?.then);
    const trees = only("t").map((r) => {
      const { place, state } = pictureOf(r);
      return isTree(place, state.then, r.row.indexOf("t"));
    });
    expect(trees).toEqual([true, true, false]);
    for (const r of RULES.filter((r) => r.refused)) {
      const { place, state } = pictureOf(r);
      expect([state.era, state.at]).toEqual(["now", r.from]);
      const can = gameOf(place).moves(state);
      expect(can.map((m) => m.letter)).not.toContain(r.refused);
    }
    for (const r of only("r")) {
      const { place } = pictureOf(r);
      expect(isBlocked(place, "then", [], r.from)).toBe(true);
      expect(isBlocked(place, "now", [], r.from)).toBe(false);
    }
  });

  it("says each thing in one short sentence", () => {
    for (const text of [
      TEXT,
      CRATES,
      ...[...RULES, ...LIMITS].map((r) => r.text),
    ])
      expect(checkText(text)).toEqual([]);
  });
});
