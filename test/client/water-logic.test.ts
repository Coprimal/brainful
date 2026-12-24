import { describe, expect, it } from "vitest";
import e01 from "../../levels/water/wt-e01.json";
import h01 from "../../levels/water/wt-h01.json";
import m01 from "../../levels/water/wt-m01.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  BOARD,
  DATA,
  GAUGE,
  MOVES,
  RULES,
  TEXT,
  TURN_BOARD,
} from "../../src/client/types/water/guide-data.ts";
import {
  cellOf,
  itemsOf,
  topOf,
} from "../../src/client/types/water/Shapes.tsx";
import { HOME_ANGLE, pickBox, project } from "../../src/core/iso.ts";
import { checkRoom, HINT_BUDGET, search } from "../../src/core/room.ts";
import {
  gameOf,
  levelProblem,
  type Pool,
  parsePool,
} from "../../src/core/types/water-sim.ts";

const LEVELS = [
  ["wt-e01", e01],
  ["wt-m01", m01],
  ["wt-h01", h01],
] as const;

type Game = ReturnType<typeof gameOf>;

/** Presses Hint from `moves` until verify accepts the play. */
function follow(game: Game, moves: string) {
  const hints = createHints(game);
  let now = moves;
  let backs = 0;
  for (let n = 0; n < 40 && !checkRoom(game, now).ok; n++) {
    const hint = hints.next(now);
    if (hint.kind === "back") backs++;
    now = hint.moves;
  }
  return { moves: now, backs };
}

/** The shortest play with no way on, or null: an easy level may have none. */
function lost(game: Game): string | null {
  const seen = new Set([game.key(game.start)]);
  const queue = [""];
  for (const moves of queue) {
    const state = stateOf(game, moves);
    if (search(game, state, HINT_BUDGET).kind === "none") return moves;
    for (const m of game.moves(state)) {
      if (seen.has(game.key(m.state))) continue;
      seen.add(game.key(m.state));
      queue.push(moves + m.letter);
    }
  }
  return null;
}

describe("water hints", () => {
  it.each(LEVELS)("%s: win from the start and a lost play", (_id, level) => {
    const game = gameOf(parsePool(level.data) as Pool);
    const start = follow(game, "");
    expect(checkRoom(game, start.moves)).toEqual({ ok: true });
    expect(start.backs).toBe(0);
    const dead = lost(game);
    expect(dead === null).toBe(level.difficulty === "easy");
    if (dead === null) return;
    const back = follow(game, dead);
    expect(checkRoom(game, back.moves)).toEqual({ ok: true });
    expect(back.backs).toBe(1);
  });

  it("stops where a gem is taken", () => {
    const game = gameOf(BOARD);
    const hints = createHints(game);
    expect(hints.next("").moves).toBe("D");
    expect(hints.next("D").moves).toBe("DLT");
  });
});

describe("a tap on a valve's wheel", () => {
  it("means its cell, from every side", () => {
    const data = {
      ground: ["000", "000", "000"],
      items: ["S.G", ".2.", "..F"],
      water: 0,
    };
    const pool = parsePool(data) as Pool;
    const at = 4;
    const state = { at, water: 0, left: pool.gems };
    const solid = itemsOf(pool, state, "D").filter((i) => !i.ghost);
    const boxes = solid.map((i) => i.box);
    for (const quarter of [0, 1, 2, 3]) {
      const angle = HOME_ANGLE + 90 * quarter;
      const view = { w: 3, h: 3, top: topOf(pool), angle };
      const hub = project(view, 1.15, 1.15, 1.05);
      for (const [dx, dy] of [
        [0, 0],
        [10, 0],
        [-10, 0],
        [0, 10],
        [0, -10],
      ] as const) {
        const hit = pickBox(view, boxes, { x: hub.x + dx, y: hub.y + dy });
        expect(cellOf(solid[hit?.box ?? -1]?.id ?? "")).toBe(at);
      }
    }
  });
});

describe("water guide data", () => {
  it("is a legal play that wins", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    expect(checkRoom(gameOf(BOARD), MOVES)).toEqual({ ok: true });
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, GAUGE, TURN_BOARD, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
  });
});
