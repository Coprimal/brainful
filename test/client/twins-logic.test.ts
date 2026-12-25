import { describe, expect, it } from "vitest";
import e01 from "../../levels/twins/tn-e01.json";
import h01 from "../../levels/twins/tn-h01.json";
import m01 from "../../levels/twins/tn-m01.json";
import { createHints, stateOf } from "../../src/client/board/room.ts";
import { checkText } from "../../src/client/help/script.ts";
import {
  type Frame,
  LESSONS,
  TURN,
} from "../../src/client/types/twins/guide-data.ts";
import { heldBack, letterOn } from "../../src/client/types/twins/logic.ts";
import {
  cellOf,
  itemsOf,
  under,
} from "../../src/client/types/twins/Shapes.tsx";
import { checkRoom, search } from "../../src/core/room.ts";
import { solution } from "../../src/core/types/twins.ts";
import {
  gameOf,
  levelProblem,
  parseStage,
  press,
  type Stage,
  type State,
} from "../../src/core/types/twins-sim.ts";

const LEVELS = [
  ["tn-e01", e01],
  ["tn-m01", m01],
  ["tn-h01", h01],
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

describe("twins hints", () => {
  it.each(LEVELS)("%s: win from the start and from a stray", (_id, level) => {
    const game = gameOf(parseStage(level.data) as Stage);
    for (const moves of ["", stray(game, 5), stray(game, 30)])
      expect(checkRoom(game, follow(game, moves))).toEqual({ ok: true });
  });

  it("win from where there was no way on", () => {
    // One on the other's head, and nothing left that could part them.
    const game = gameOf(
      parseStage({
        ground: ["0000", "0330"],
        items: ["FSSF", "...."],
      }) as Stage,
    );
    const lost = "RR";
    expect(search(game, stateOf(game, lost), 60_000).kind).toBe("none");
    expect(checkRoom(game, follow(game, lost))).toEqual({ ok: true });
  });

  it("need all three on top of each other in the hard one", () => {
    const game = gameOf(parseStage(h01.data) as Stage);
    const isTower = ({ walkers }: State) =>
      new Set(walkers.map((o) => o.cell)).size === 1;
    const low: Game = {
      ...game,
      moves: (s) => game.moves(s).filter((m) => !isTower(m.state)),
    };
    expect(search(low, low.start, 60_000).kind).toBe("none");
  });
});

describe("a tap", () => {
  const stage = parseStage({
    ground: ["0000", "0000", "0003", "0000"],
    items: ["S...", ".S..", "..F.", "..F."],
  }) as Stage;
  const at = (...cells: number[]): State => ({
    walkers: cells.map((cell) => ({ cell, z: 0 })),
  });

  it("goes the way in which the cell lies beside a walker", () => {
    const { start } = gameOf(stage);
    expect(letterOn(stage, start, 9)).toBe("D");
    expect(letterOn(stage, start, 6)).toBe("R");
    expect(letterOn(stage, start, 15)).toBeNull();
    expect(cellOf("cell 6")).toBe(6);
    expect(cellOf("walker 1")).toBe(-1);
  });

  it("goes on the way of the last step on a cell that lies two ways", () => {
    // Below the one, left of the other; both could go there.
    expect(letterOn(stage, at(0, 5), 4)).toBeNull();
    expect(letterOn(stage, at(0, 5), 4, "R")).toBeNull();
    expect(letterOn(stage, at(0, 5), 4, "D")).toBe("D");
    // Between two in a row: both walk on.
    expect(letterOn(stage, at(0, 2), 1, "R")).toBe("R");
  });

  it("takes the way that leads somebody there", () => {
    // Cell 3 is high: from 2 it can't be climbed, from 7 it can.
    const wall = parseStage({
      ground: ["0002", "0001", "0000", "0000"],
      items: ["..S.", "...S", "F...", "F..."],
    }) as Stage;
    expect(letterOn(wall, gameOf(wall).start, 3)).toBe("U");
  });
});

describe("the board", () => {
  it("draws who is who all the time, and marks what they stand on", () => {
    const stage = parseStage(h01.data) as Stage;
    const game = gameOf(stage);
    const moves = follow(game, "");
    for (let n = 0; n <= moves.length; n++) {
      const state = stateOf(game, moves.slice(0, n));
      const items = itemsOf(stage, state, "D");
      const ids = items.map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.filter((id) => id.startsWith("walker"))).toHaveLength(3);
      for (const id of under(state)) expect(ids).toContain(id);
    }
  });

  it("knows who was held back", () => {
    const BOARD = LESSONS[0]?.board as Stage;
    const game = gameOf(BOARD);
    expect(heldBack(BOARD, stateOf(game, ""), "R")).toEqual([false, false]);
    expect(heldBack(BOARD, stateOf(game, "RR"), "RRR")).toEqual([false, true]);
    expect(heldBack(BOARD, null, "")).toEqual([]);
  });
});

describe("twins guide data", () => {
  it.each(LESSONS)("plays $name.en to the end, after one wrong tap", (one) => {
    const { data, board, frames } = one;
    expect(levelProblem(data)).toBeUndefined();
    const game = gameOf(board);
    const moves = frames[frames.length - 1]?.moves ?? "";
    expect(checkRoom(game, moves)).toEqual({ ok: true });
    // No press too many.
    expect(solution(data)?.moves).toHaveLength(moves.length);
    expect(frames.filter((f) => f.isStuck)).toHaveLength(1);
    for (const [i, f] of frames.entries()) {
      if (i === 0) continue;
      const before = (frames[i - 1] as Frame).state;
      // The hand taps what does it on a real board.
      expect(letterOn(board, before, f.tap)).toBe(f.dir);
      const can = game.moves(before).some((m) => m.letter === f.dir);
      expect(can).toBe(!f.isStuck);
    }
  });

  it("tells the truth about towers", () => {
    const flat = { w: 3, h: 1, ground: [0, 0, 0] };
    const [two, one] = LESSONS[1]?.rules ?? [];
    expect(press(flat, two?.walkers ?? [], "R").went).not.toContain(true);
    const wall = { ...flat, ground: [0, 0, 2] };
    const up = press(wall, one?.walkers ?? [], "R").walkers;
    expect(up.map((o) => `${o.cell}/${o.z}`)).toEqual(["1/1", "1/2", "1/0"]);
  });

  it("says it in a few short words", () => {
    const texts = LESSONS.flatMap((l) => [
      l.text,
      ...l.rules.map((r) => r.text),
    ]);
    for (const text of [TURN, ...texts]) expect(checkText(text)).toEqual([]);
  });
});
