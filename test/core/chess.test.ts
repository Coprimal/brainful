import { describe, expect, it } from "vitest";
import e01 from "../../levels/chess/cm-e01.json";
import e02 from "../../levels/chess/cm-e02.json";
import h01 from "../../levels/chess/cm-h01.json";
import m01 from "../../levels/chess/cm-m01.json";
import m02 from "../../levels/chess/cm-m02.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  idle,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/chess.ts";
import {
  attacks,
  type Board,
  boardOf,
  type Cells,
  isChecked,
  kingOf,
  levelProblem,
  after as put,
  sideOf,
  stepsOf,
} from "../../src/core/types/chess-sim.ts";
import {
  answer,
  begin,
  keys,
  mateIn,
  moved,
  playOf,
} from "../../src/core/types/chess-solve.ts";

const LEVELS = [e01, e02, m01, m02, h01];
const level = (data: unknown) => ({ ...e01, data }) as unknown as Level;
const board = (rows: string[], moves = 1) => boardOf({ rows, moves });
/** Where the white piece on `from` can go. */
const to = (b: Board, from: number) =>
  stepsOf(b, b.start, sideOf(b.start[from] ?? ".") ?? "white")
    .filter((s) => s.from === from)
    .map((s) => s.to)
    .sort((x, y) => x - y);

/** Random boards, the same ones each time. */
function boards(set: string, count: number, moves: number): Board[] {
  let seed = 5;
  const next = (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const out: Board[] = [];
  while (out.length < count) {
    const cells = Array<string>(16).fill(".");
    for (const piece of set) {
      let i = next(16);
      while (cells[i] !== ".") i = next(16);
      cells[i] = piece;
    }
    const rows = [0, 4, 8, 12].map((i) => cells.slice(i, i + 4).join(""));
    if (!levelProblem({ rows, moves })) out.push(boardOf({ rows, moves }));
  }
  return out;
}

describe("chess moves", () => {
  it("moves each piece as in chess", () => {
    expect(to(board(["....", ".K..", "....", "...k"]), 5)).toEqual([
      0, 1, 2, 4, 6, 8, 9,
    ]);
    const one = (piece: string) =>
      to(board([".....", ".....", `..${piece}..`, ".....", "K...."]), 12);
    expect(one("N")).toEqual([1, 3, 5, 9, 15, 19, 21, 23]);
    expect(one("R")).toEqual([2, 7, 10, 11, 13, 14, 17, 22]);
    expect(one("B")).toEqual([0, 4, 6, 8, 16, 18, 24]);
    expect(one("Q")).toHaveLength(15);
  });

  it("moves a pawn one square, takes aslant, and makes a queen of it", () => {
    const b = board(["..k.", "r.r.", ".P..", "...K"]);
    expect(to(b, 9)).toEqual([4, 5, 6]);
    const last = board(["....", ".P..", "...k", "K..."]);
    expect(put(last, last.start, { from: 5, to: 1 })[1]).toBe("Q");
    const blocked = board([".k..", ".n..", ".P..", "...K"]);
    expect(to(blocked, 9)).toEqual([]);
    const down = board(["...K", "k...", ".p..", "...."]);
    expect(put(down, down.start, { from: 9, to: 13 })[13]).toBe("q");
  });

  it("never leaves its own king in check", () => {
    // Pinned: the rook may only go along the line, up to taking the attacker.
    const pin = board([".r.k", "....", ".R..", ".K.."]);
    expect(to(pin, 9)).toEqual([1, 5]);
    // In check twice: only the king can move.
    const twice = board([".r.k", "...b", "R...", ".K.."]);
    expect(isChecked(twice, twice.start, "white")).toBe(true);
    expect(to(twice, 8)).toEqual([]);
    // Taking a guarded piece is no way out.
    const guarded = board(["k...", ".Q..", "..K.", "...."]);
    expect(to(guarded, 0)).toEqual([]);
    // Nor is stepping back along the line of the check.
    const line = board([".k.R", "....", "....", "K..."]);
    expect(to(line, 1)).toEqual([4, 5, 6]);
  });

  it("finds a check the same way from both ends", () => {
    for (const b of boards("KQRBNPkqrbnp", 60, 1))
      for (const side of ["white", "black"] as const) {
        const king = kingOf(b.start, side);
        const isHit = b.start.some(
          (p, i) =>
            sideOf(p) === (side === "white" ? "black" : "white") &&
            attacks(b, b.start, i).includes(king),
        );
        expect(isChecked(b, b.start, side)).toBe(isHit);
      }
  });
});

describe("chess search", () => {
  /** The same question with no cache, no budget and no short cut. */
  const plain = (b: Board, cells: Cells, n: number): boolean =>
    n > 0 &&
    stepsOf(b, cells, "white").some((s) => {
      const then = put(b, cells, s);
      const ways = stepsOf(b, then, "black");
      return ways.length === 0
        ? isChecked(b, then, "black")
        : ways.every((w) => plain(b, put(b, then, w), n - 1));
    });

  it.each(["KQk", "KRRk", "KRNkp", "KQkr"])(
    "agrees with a plain search on %s",
    (set) => {
      for (const b of boards(set, 25, 2)) {
        const n = mateIn(b, b.start, 2);
        expect(plain(b, b.start, 1)).toBe(n === 1);
        expect(plain(b, b.start, 2)).toBe(n !== null);
      }
    },
  );

  it("answers so that no mate is missed by luck", () => {
    // After a wrong first move of any level there is no mate in time.
    for (const l of LEVELS) {
      const b = boardOf(l.data);
      const good = keys(b, b.start, b.limit);
      for (const s of stepsOf(b, b.start, "white")) {
        if (
          good !== "unknown" &&
          good.some((k) => k.to === s.to && k.from === s.from)
        )
          continue;
        const play = moved(b, begin(b), s);
        const reply = answer(b, play.cells, b.limit - 1);
        if (!reply) continue;
        expect(mateIn(b, put(b, play.cells, reply), b.limit - 1)).toBeNull();
      }
    }
  });

  it("tells a draw from a mate", () => {
    const b = board(["k...", "....", "...Q", "..K."]);
    expect(moved(b, begin(b), { from: 11, to: 6 }).state).toBe("draw");
    expect(playOf(b, [[11, 6]])?.state).toBe("draw");
    expect(
      verify(level({ rows: ["k...", "....", "...Q", "..K."], moves: 1 }), {
        moves: [[11, 6]],
      }),
    ).toEqual({ ok: false, reason: "no-mate" });
  });
});

describe("chess levels", () => {
  it.each(LEVELS)("$id has one way to begin, and is solved", (l) => {
    expect(unique(l.data)).toBe("unique");
    expect(idle(l.data)).toBe(false);
    expect(solution(l.data)?.moves).toHaveLength(l.data.moves);
    expect(verify(level(l.data), solution(l.data))).toEqual({ ok: true });
  });

  it("knows an easy board", () => {
    expect(LEVELS.map((l) => direct(l.data))).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });

  it("refuses a play that is not one", () => {
    const play = (data: unknown, moves: unknown) =>
      verify(level(data), { moves }).reason;
    expect(play(e01.data, [])).toBe("no-mate");
    expect(play(e01.data, [[11, 12]])).toBe("no-mate");
    expect(play(e01.data, [[11, 5]])).toBe("not-a-move");
    expect(play(e01.data, [[3, 4]])).toBe("not-a-move");
    expect(
      play(e01.data, [
        [11, 12],
        [12, 2],
      ]),
    ).toBe("too-many-moves");
    expect(play(e01.data, [[11, 99]])).toBe("invalid-submission");
    expect(verify(level(e01.data), null).ok).toBe(false);
    const all = solution(h01.data)?.moves ?? [];
    expect(play(h01.data, all.slice(0, 2))).toBe("no-mate");
    expect(play(h01.data, [...all].reverse())).toBe("not-a-move");
  });

  it("keeps the answers to the plays handed in", () => {
    // A change here makes stored plays end without a mate.
    expect(
      playOf(
        boardOf(h01.data),
        (solution(h01.data)?.moves ?? []) as [number, number][],
      )?.line,
    ).toEqual([
      { from: 5, to: 8 },
      { from: 3, to: 2 },
      { from: 22, to: 11 },
      { from: 2, to: 1 },
      { from: 8, to: 6 },
    ]);
  });

  it("refuses a broken board", () => {
    const rows = ["k...", "....", "....", "...K"];
    const why = (d: object) => levelProblem({ rows, moves: 1, ...d });
    expect(why({})).toBeNull();
    expect(why({ moves: 4 })).toBe("moves");
    expect(why({ moves: 1.5 })).toBe("moves");
    expect(why({ rows: rows.slice(1) })).toBe("size");
    expect(why({ rows: ["k...", "...", "....", "...K"] })).toBe(
      "not-rectangular",
    );
    expect(why({ rows: ["k..x", "....", "....", "...K"] })).toBe(
      "bad-character",
    );
    expect(why({ rows: ["k..k", "....", "....", "...K"] })).toBe("kings");
    expect(why({ rows: ["k.P.", "....", "....", "...K"] })).toBe("pawn-row");
    expect(why({ rows: ["k..R", "....", "....", "...K"] })).toBe(
      "black-in-check",
    );
    expect(why({ rows: ["kK..", "....", "....", "...."] })).toBe(
      "black-in-check",
    );
    expect(why({ rows: ["kPPP", "PPPP", "PPPP", "PPPK"] })).toBe("pieces");
    for (const bad of [null, 3, [], { rows: 1 }, { rows: [1, 2, 3, 4] }])
      expect(levelProblem(bad)).not.toBeNull();
    expect(schema.safeParse({ rows, moves: 1, more: 1 }).success).toBe(false);
  });
});
