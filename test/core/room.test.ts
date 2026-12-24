import { describe, expect, it } from "vitest";
import {
  type Allowed,
  type Boxed,
  beside,
  canWalk,
  checkRoom,
  DIRS,
  isIdle,
  type Move,
  moveOf,
  parseRoom,
  playSeen,
  type Room,
  type RoomGame,
  replayRoom,
  roomProblem,
  roomSeen,
  search,
  topOf,
  WELL,
} from "../../src/core/room.ts";
import { seen } from "../../src/core/types/climb.ts";

// Games made up for the test, none of a real type.

/** Along a line to 10: a step, or a leap of five; no steps from 5 on. */
const line: RoomGame<number> = {
  start: 0,
  key: (at) => at,
  moves: (at) => [
    ...(at < 5 ? [{ letter: "s", state: at + 1, isUse: false }] : []),
    ...(at < 6 ? [{ letter: "L", state: at + 5, isUse: true }] : []),
  ],
  isWon: (at) => at === 10,
};

/** A walker who may call the one box to where they stand, and rides up on it. */
type State = { at: number; box: Boxed };
const calling = (room: Room, canCall: boolean): RoomGame<State> => ({
  start: { at: room.start, box: { cell: room.items.indexOf("+"), z: 0 } },
  key: (s) => `${s.at} ${s.box.cell}`,
  moves: ({ at, box }) => {
    const top = (cell: number) => topOf(room, [box], cell);
    const walks = DIRS.flatMap((letter): Move<State>[] => {
      const to = beside(room, at, letter);
      return to >= 0 && canWalk(top(at), top(to))
        ? [{ letter, state: { at: to, box }, isUse: false }]
        : [];
    });
    if (!canCall || box.cell === at) return walks;
    const called = { cell: at, z: room.ground[at] ?? 0 };
    return [...walks, { letter: "1", state: { at, box: called }, isUse: true }];
  },
  isWon: ({ at }) => at === room.flag,
});

const ALLOWED: Allowed = { "+": [1, 1], "0": [0, 2] };
const room = (ground: string[], items: string[]) =>
  parseRoom({ ground, items }, ALLOWED) as Room;
const HIGH = room(["0002", "0000"], ["...F", "S+.."]);

describe("the search of a room", () => {
  it("finds the fewest moves, and the play wins", () => {
    expect(search(line, 0, 100)).toEqual({ kind: "found", moves: "LL" });
    const game = calling(HIGH, true);
    const r = search(game, game.start, 1_000);
    // Three steps to stand under the flag, the call, the step up.
    expect(r).toMatchObject({ kind: "found" });
    const moves = r.kind === "found" ? r.moves : "";
    expect(moves).toHaveLength(5);
    expect(checkRoom(game, moves)).toEqual({ ok: true });
    expect(checkRoom(game, moves.slice(0, -1)).ok).toBe(false);
  });

  it("finds a longer way with fewer uses", () => {
    const within = { moves: 20, uses: 1 };
    expect(search(line, 0, 100, within)).toEqual({
      kind: "found",
      moves: "sssssL",
    });
    expect(search(line, 0, 100, { moves: 5, uses: 1 }).kind).toBe("none");
  });

  it("says unknown, never none, when the budget is spent", () => {
    const game = calling(HIGH, true);
    expect(search(game, game.start, 5)).toEqual({ kind: "unknown" });
    const plain = calling(HIGH, false);
    expect(search(plain, plain.start, 5)).toEqual({ kind: "unknown" });
    expect(search(plain, plain.start, 1_000)).toEqual({ kind: "none" });
  });

  it("knows a level that does without the force", () => {
    expect(isIdle(calling(HIGH, false))).toBe(false);
    const low = room(["0001", "0000"], ["...F", "S+.."]);
    expect(isIdle(calling(low, false))).toBe(true);
  });

  it("stops a replay at a refused move", () => {
    const game = calling(HIGH, true);
    expect(moveOf(game, game.start, "L")).toBeUndefined();
    const { states, isLegal } = replayRoom(game, "RL".repeat(2));
    expect([states.length, isLegal]).toEqual([5, true]);
    expect(replayRoom(game, "RLLR")).toMatchObject({ isLegal: false });
    expect(checkRoom(game, "RLLR")).toEqual({
      ok: false,
      reason: "illegal-move",
    });
  });
});

describe("the map of a room", () => {
  it("takes the characters a type allows, in their number", () => {
    const ok = { ground: ["01", "23"], items: ["S+", "0F"] };
    const items = (...rows: string[]) =>
      roomProblem({ ...ok, items: rows }, ALLOWED);
    expect(roomProblem(ok, ALLOWED)).toBeUndefined();
    expect(items("S+", "-F")).toBe("bad-character");
    expect(items("S.", "0F")).toBe("too-few-+");
    expect(items("S+", "+F")).toBe("too-many-+");
    expect(items("S+", "0.")).toBe("too-few-F");
    expect(items("S+")).toBe("size");
    expect(roomProblem({ ...ok, ground: ["04", "00"] }, ALLOWED)).toBe(
      "bad-height",
    );
    for (const bad of [null, [], "x", {}, { ground: [1], items: ["S"] }])
      expect(roomProblem(bad, ALLOWED)).toBeTypeOf("string");
  });

  it("counts a floating box from where it is", () => {
    const boxes = [{ cell: 0, z: 1 }];
    expect(topOf(HIGH, boxes, 0)).toBe(2);
    expect(topOf(HIGH, boxes, 1)).toBe(0);
  });

  it("is seen as Step Up sees its boards", () => {
    const maps = [
      { ground: ["0000", "0000", "0200"], items: ["...S", "..B.", ".F.."] },
      { ground: ["1111", "3011", "1111"], items: ["....", "F...", "SB.."] },
      { ground: ["0001", "0000"], items: ["...F", "SB.."] },
      // The start is right behind the high block in the middle.
      { ground: ["000", "030", "000"], items: [".S.", "F..", "..B"] },
    ];
    const found = maps.map((data) => {
      const r = parseRoom(data, { B: [1, 1] }) as Room;
      const cell = r.items.indexOf("B");
      const pieces = [r.start, r.flag, cell];
      const boxes = [{ cell, z: r.ground[cell] ?? 0 }];
      // As if a solution went all over the room.
      const needed = r.ground.map((_, i) => i);
      return roomSeen(r, boxes, pieces, needed);
    });
    expect(found).toEqual(["turned", "never", "home", "lost"]);
    expect(maps.slice(0, 2).map(seen)).toEqual(["turned", "never"]);
  });

  it("takes cells without a floor, and more walkers, only where allowed", () => {
    const data = { ground: ["1.0"], items: ["S.F"] };
    expect(roomProblem(data, {})).toBe("bad-height");
    const r = parseRoom(data, {}, true) as Room;
    expect(r.ground).toEqual([1, WELL, 0]);
    // Nobody walks there, from no height.
    expect(canWalk(3, topOf(r, [], 1))).toBe(false);

    const two = { ground: ["0000"], items: ["SSFF"] };
    expect(roomProblem(two, {})).toBe("too-many-S");
    const pair: Allowed = { S: [2, 3], F: [2, 3] };
    expect(roomProblem(two, pair)).toBeUndefined();
    expect(roomProblem({ ...two, items: ["S.FF"] }, pair)).toBe("too-few-S");
  });

  it("is followed through every state of a play", () => {
    const size = { w: 3, h: 3 };
    const flat = Array<number>(9).fill(0);
    const pit = [2, 2, 2, 2, 0, 2, 2, 2, 2];
    const one = (ground: number[], at: number, boxes: Boxed[] = []) => ({
      ground,
      boxes,
      pieces: [at],
    });
    expect(playSeen(size, [one(flat, 0), one(flat, 4)])).toBe("home");
    // Only half way does the floor round the walker rise and hide them.
    expect(playSeen(size, [one(flat, 0), one(pit, 4), one(flat, 8)])).toBe(
      "never",
    );
    // It rises all the same, but nobody has to be seen down there.
    expect(playSeen(size, [one(flat, 0), one(pit, 0), one(flat, 8)])).toBe(
      "turned",
    );
    // A box to work with: down in the pit, under one that hangs over it.
    const box = [
      { cell: 4, z: 0 },
      { cell: 4, z: 2 },
    ];
    const parts = (k: number) => [
      one(flat, 0),
      { ...one(pit, 0, box), parts: [k] },
    ];
    expect(playSeen(size, parts(0))).toBe("never");
    expect(playSeen(size, parts(1))).toBe("home");
    // Behind a high block at home, seen from the other sides.
    const hidden = { ...one(flat, 0), boxes: [{ cell: 4, z: 0 }], parts: [0] };
    const wall = [0, 0, 0, 0, 0, 0, 0, 3, 0];
    expect(playSeen(size, [{ ...hidden, ground: wall }])).toBe("lost");
    // A well has no top to be seen.
    const well = flat.map((z, i) => (i === 4 ? WELL : z));
    expect(playSeen(size, [one(well, 0)])).toBe("home");
  });
});
