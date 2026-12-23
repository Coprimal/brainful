import { describe, expect, it } from "vitest";
import e01 from "../../levels/sight/vw-e01.json";
import h01 from "../../levels/sight/vw-h01.json";
import m01 from "../../levels/sight/vw-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FILLS,
  LIT,
  RULES,
  TAPS,
  TEXT,
  WRONG,
} from "../../src/client/types/sight/guide-data.ts";
import {
  type Board,
  clashes,
  keyCell,
  MARK,
  nextHint,
  nextInCell,
  rowsOf,
  setCell,
  startBoard,
  viewsOf,
} from "../../src/client/types/sight/logic.ts";
import {
  check,
  NONE,
  type SightData,
  seen,
  shapesOf,
} from "../../src/core/types/sight-sim.ts";
import {
  looks,
  openOptions,
  unique,
} from "../../src/core/types/sight-solve.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data as SightData] as const);
const EASY = e01.data as SightData;
/** Made up: the first row is seen as "b", or as "c" with three shapes. */
const TWO: SightData = {
  n: 3,
  shapes: 2,
  top: "bb.",
  right: "a.b",
  bottom: "aa.",
  left: "b.a",
  givens: ["...", ".a.", "..."],
};
const THREE: SightData = {
  n: 4,
  shapes: 3,
  top: "....",
  right: "....",
  bottom: "....",
  left: "c...",
};

/** Presses Hint from `board` until it has nothing to say. */
function follow(data: SightData, board: Board): Board {
  let now = board;
  for (let i = 0; i < 60; i++) {
    const h = nextHint(data, now);
    if (!h) break;
    now = setCell(data, now, h, h.c);
  }
  return now;
}

describe("sight hints", () => {
  it.each(LEVELS)(
    "%s: end solved, from the start and from wrong cells",
    (_id, data) => {
      const start = startBoard(data);
      expect(check(data, rowsOf(follow(data, start)))).toEqual({ ok: true });
      for (const c of ["a", MARK]) {
        const wrong = start.map((r) => r.replaceAll(NONE, c));
        expect(check(data, rowsOf(follow(data, wrong)))).toEqual({ ok: true });
      }
    },
  );

  it("start with a shape that one row or column settles", () => {
    // The square seen from the left stands before the given circle.
    expect(nextHint(EASY, startBoard(EASY))).toEqual({ x: 0, y: 1, c: "b" });
  });
});

describe("sight board", () => {
  it("goes through the shapes, the note and nothing", () => {
    const round = ["a", "b", MARK, NONE];
    expect(round.map((c) => nextInCell(TWO, c))).toEqual([
      "b",
      MARK,
      NONE,
      "a",
    ]);
  });

  it("reads the keys, up to the level's shapes", () => {
    expect(
      ["1", "2", "3", "0", "X", "Backspace", "q"].map((k) => keyCell(TWO, k)),
    ).toEqual(["a", "b", null, MARK, MARK, NONE, null]);
    expect(keyCell(THREE, "3")).toBe("c");
  });

  it("never changes a given", () => {
    const start = startBoard(TWO);
    expect(setCell(TWO, start, { x: 1, y: 1 }, "b")).toBe(start);
  });

  it("marks a shape twice in a line, and one note too many", () => {
    expect(clashes(TWO, ["a.a", ".a.", "..."])).toEqual(
      new Set(["0,0", "2,0"]),
    );
    expect(clashes(TWO, ["xx.", ".a.", "..."])).toEqual(
      new Set(["0,0", "1,0"]),
    );
    expect(clashes(TWO, [".xa", "ba.", "a.."]).size).toBe(0);
  });

  it("calls a view broken only when it is sure to be", () => {
    // The first row is seen as "b" from the left.
    const left = (row: string) =>
      viewsOf(TWO, [row, ".a.", "..."]).find(
        (v) => v.side === "left" && v.at === 0,
      )?.state;
    expect(left("...")).toBe("open");
    // The cells before the circle can still hold the square.
    expect(left("..a")).toBe("open");
    expect(left("a..")).toBe("broken");
    expect(left("xa.")).toBe("broken");
    // Both shapes are there, so the first cell is empty.
    expect(left(".ab")).toBe("broken");
    expect(left(".ba")).toBe("met");
    expect(left("b..")).toBe("open");
    // Three shapes: the triangle is there already, behind the circle.
    const three = viewsOf(THREE, [".ac.", "....", "....", "...."]);
    expect(three.find((v) => v.side === "left" && v.at === 0)?.state).toBe(
      "broken",
    );
  });
});

describe("sight guide data", () => {
  it("is a board with one answer; each fill follows from its column", () => {
    expect(unique(DEMO)).toBe("unique");
    /** What the column of `f` says of it, where its edge shapes are or not. */
    const said = (d: SightData, board: Board, f: { x: number; y: number }) => {
      const known = openOptions(d).map((r, y) => {
        const row = board[y] ?? "";
        const full = shapesOf(d).every((s) => row.includes(s));
        return r.map((o, x) => (row[x] !== NONE || full ? (row[x] ?? o) : o));
      });
      return looks(d, known)[1][f.y]?.[f.x];
    };
    const blind = { ...DEMO, top: "...", bottom: "..." };
    let board = startBoard(DEMO);
    const alone = FILLS.map((f) => {
      expect(said(DEMO, board, f)).toBe(f.c);
      const without = said(blind, board, f) === f.c;
      board = setCell(DEMO, board, f, f.c);
      return without;
    });
    expect(check(DEMO, board)).toEqual({ ok: true });
    // The first and the third need the edge shape at the top.
    expect(alone).toEqual([false, true, false, true]);
  });

  it("tries a shape that only breaks the view over it, then the right one", () => {
    const start = startBoard(DEMO);
    const tried = setCell(DEMO, start, WRONG, WRONG.c);
    expect(clashes(DEMO, tried).size).toBe(0);
    const red = viewsOf(DEMO, tried).filter((v) => v.state === "broken");
    expect(red.map((v) => [v.side, v.at])).toEqual([["top", WRONG.x]]);
    // The hand's taps, played on the board, end solved.
    let board = start;
    let at = { x: 0, y: 0 };
    for (const tap of TAPS) {
      if (tap[0] === "c") at = { x: Number(tap[1]), y: Number(tap[2]) };
      else board = setCell(DEMO, board, at, tap[1] ?? "");
    }
    expect(check(DEMO, board)).toEqual({ ok: true });
  });

  it("lights the column of every tap, in order", () => {
    const lit = LIT.flatMap(({ x, from, to }) =>
      TAPS.slice(from, to + 1).map((tap) => [tap, x] as const),
    );
    expect(lit.map(([tap]) => tap)).toEqual(TAPS);
    for (const [tap, x] of lit)
      if (tap[0] === "c") expect(tap[1]).toBe(String(x));
  });

  it("shows true strips, in short text", () => {
    expect(checkText(TEXT)).toEqual([]);
    for (const { row, edge, over, text } of RULES) {
      expect(checkText(text)).toEqual([]);
      if (!edge) continue;
      expect(seen(row)).toBe(edge.s);
      expect(row.indexOf(edge.s)).toBe(over);
    }
  });
});
