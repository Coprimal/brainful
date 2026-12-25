import { describe, expect, it } from "vitest";
import e01 from "../../levels/chess/cm-e01.json";
import e02 from "../../levels/chess/cm-e02.json";
import h01 from "../../levels/chess/cm-h01.json";
import m01 from "../../levels/chess/cm-m01.json";
import m02 from "../../levels/chess/cm-m02.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  ESCAPE,
  hasPiece,
  KEYS,
  MOVES,
  PIECES,
  RIGHT,
  RIGHT_TAP,
  RULES,
  TAPS,
  TEXT,
  WRONG,
  WRONG_TAP,
} from "../../src/client/types/chess/guide-data.ts";
import {
  answered,
  type Board,
  begin,
  boardOf,
  cellsAfter,
  isBlackNext,
  isChecked,
  isDark,
  isLost,
  menOf,
  moved,
  movesLeft,
  movesOf,
  nextHint,
  type Play,
  reviewPlay,
  stepsFrom,
  stepsOf,
  undone,
} from "../../src/client/types/chess/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/chess.ts";

const LEVELS = [e01, e02, m01, m02, h01];

/** Presses Hint until the board is solved, Black answering in between. */
function hinted(b: Board, start: Play): Play {
  let play = start;
  for (let n = 0; n < 12 && play.state !== "mate"; n++) {
    if (isBlackNext(play)) play = answered(b, play);
    const hint = nextHint(b, play);
    play = hint.kind === "back" ? hint.play : moved(b, play, hint.step);
  }
  return play;
}

/** A play whose every move is the last on offer. */
function stray(b: Board): Play {
  let play = begin(b);
  while (play.state === "open") {
    const step = stepsOf(b, play.cells, "white").at(-1);
    if (!step) break;
    play = answered(b, moved(b, play, step));
  }
  return play;
}

describe("chess board", () => {
  it("follows the pieces, those taken too", () => {
    const b = boardOf(e02.data);
    const play = moved(b, begin(b), { from: 20, to: 10 });
    const men = menOf(b, play.line);
    expect(men.find((m) => m.id === 20)).toEqual({
      id: 20,
      piece: "Q",
      at: 10,
      gone: false,
    });
    expect(men.find((m) => m.id === 10)?.gone).toBe(true);
    expect(men).toHaveLength(5);
  });

  it("turns a pawn into a queen where it lands", () => {
    const b = boardOf({ rows: ["....", ".P..", "...k", "K..."], moves: 1 });
    const men = menOf(b, [{ from: 5, to: 1 }]);
    expect(men.find((m) => m.id === 5)?.piece).toBe("Q");
  });

  it("gives White the move only on its turn", () => {
    const b = boardOf(m02.data);
    const play = moved(b, begin(b), { from: 11, to: 10 });
    expect(isBlackNext(play)).toBe(true);
    expect(stepsFrom(b, play, 12)).toEqual([]);
    const next = answered(b, play);
    expect(isBlackNext(next)).toBe(false);
    expect(stepsFrom(b, next, 12).length).toBeGreaterThan(0);
    expect(movesLeft(b, next.line)).toBe(1);
  });

  it("takes one move back with its answer", () => {
    const b = boardOf(m02.data);
    const one = moved(b, begin(b), { from: 11, to: 10 });
    expect(undone(b, one)).toEqual(begin(b));
    expect(undone(b, answered(b, one))).toEqual(begin(b));
    const lost = stray(b);
    expect(isLost(lost)).toBe(true);
    const back = undone(b, lost);
    expect(back.state).toBe("open");
    expect(back.line).toHaveLength(2);
    expect(back.cells).toEqual(cellsAfter(b, back.line));
  });

  it("shows a review only when verify accepts it", () => {
    const b = boardOf(h01.data);
    const sub = solution(h01.data);
    expect(movesOf(reviewPlay(b, sub))).toEqual(sub?.moves);
    for (const bad of [
      null,
      {},
      { moves: [null] },
      { moves: sub?.moves.slice(1) },
    ])
      expect(reviewPlay(b, bad)).toEqual(begin(b));
  });

  it("has a dark square on White's left", () => {
    expect(isDark({ w: 5, h: 5 }, 20)).toBe(true);
    expect(isDark({ w: 4, h: 6 }, 20)).toBe(true);
    expect(isDark({ w: 4, h: 6 }, 21)).toBe(false);
  });
});

describe("chess hint", () => {
  it.each(LEVELS)("leads $id to the mate, also from a lost play", (l) => {
    const b = boardOf(l.data);
    for (const start of [begin(b), stray(b)]) {
      const play = hinted(b, start);
      expect(verify(l as unknown as Level, { moves: movesOf(play) })).toEqual({
        ok: true,
      });
    }
  });
});

describe("chess guide", () => {
  it("plays a check the king escapes, then the mate", () => {
    const b = boardOf(DEMO);
    const wrong = moved(b, begin(b), WRONG);
    expect(isChecked(b, wrong.cells, "black")).toBe(true);
    expect(answered(b, wrong).line).toEqual([WRONG, ESCAPE]);
    expect(isLost(answered(b, wrong))).toBe(true);
    expect(moved(b, begin(b), RIGHT).state).toBe("mate");
    expect(TAPS[WRONG_TAP]).toBe(`c${WRONG.to}`);
    expect(TAPS[RIGHT_TAP]).toBe(`c${RIGHT.to}`);
  });

  it("draws true strips and keeps its texts short", () => {
    const [check, mate, draw, pawn] = RULES.map(({ strip }) => {
      const b = boardOf({ rows: strip.rows, moves: 1 });
      const ways = stepsOf(b, b.start, "black").length;
      return { b, ways, isHit: isChecked(b, b.start, "black") };
    });
    expect(check?.isHit).toBe(true);
    expect([mate?.isHit, mate?.ways]).toEqual([true, 0]);
    expect([draw?.isHit, draw?.ways]).toEqual([false, 0]);
    const step = pawn && stepsOf(pawn.b, pawn.b.start, "white")[0];
    expect(step && cellsAfter(pawn.b, [step]).join("")).toBe(
      RULES[3]?.strip.next?.join(""),
    );
    for (const { text } of RULES) expect(checkText(text)).toEqual([]);
    expect(checkText(TEXT)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
    expect(
      PIECES.map(
        ({ rows }) =>
          stepsOf(boardOf({ rows, moves: 1 }), [...rows.join("")], "white")
            .length,
      ),
    ).toEqual([8, 16, 8, 8, 8, 3]);
  });

  it("shows only the pieces a level has, of either side", () => {
    const shown = (rows?: string[]) =>
      PIECES.filter(({ of }) => hasPiece(rows && { rows, moves: 1 }, of))
        .map(({ of }) => of)
        .join("");
    expect(shown(["k...", "p.N.", "...K"])).toBe("knp");
    expect(shown(["k...", ".R..", "...K"])).toBe("kr");
    expect(shown()).toBe("kqrbnp"); // no level: the page of the whole type
    const rules = RULES.filter(({ of }) =>
      hasPiece({ rows: ["k..", "..R", "K.."], moves: 1 }, of),
    );
    expect(rules).toHaveLength(RULES.length - 1);
    expect(checkText(MOVES)).toEqual([]);
  });
});
