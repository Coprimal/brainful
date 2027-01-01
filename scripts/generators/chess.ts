// Makes boards of Checkmate: random positions on 4x4 and 5x5, searched with the
// type's own solver. A position is kept when one first move alone forces mate in
// the number of moves of its aim, and every piece it does not need for that is
// taken off it first. No two boards are one piece's move apart.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { direct, idle, unique } from "../../src/core/types/chess.ts";
import {
  after,
  type Board,
  boardOf,
  type ChessData,
  isChecked,
  kingOf,
  levelProblem,
  type Step,
  stepsOf,
} from "../../src/core/types/chess-sim.ts";
import { keys, mateIn } from "../../src/core/types/chess-solve.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

const PROMPTS: Readonly<Record<Ranked, string>> = {
  easy: "You play White. Checkmate the black king in one move.",
  medium: "You play White. Checkmate the black king in two moves.",
  hard: "You play White. Checkmate the black king in three moves.",
};

/** What is drawn for an aim: the moves to mate and the pieces beside the
 * kings. */
type Recipe = { moves: number; white: Range; black: Range };

const RECIPES: Readonly<Record<Ranked, Recipe>> = {
  easy: { moves: 1, white: [1, 3], black: [0, 3] },
  medium: { moves: 2, white: [1, 3], black: [0, 3] },
  hard: { moves: 3, white: [1, 4], black: [0, 3] },
};

const SIZES = [4, 5];
const KINDS = ["q", "r", "b", "n", "p"];
/** As many of a kind as a side starts a game with, two pawns at most. */
const MOST: Readonly<Record<string, number>> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 2,
};
/** As on every hand-made board: fewer are a school ending. */
const LEAST_PIECES = 4;
/** Positions drawn in one try. */
const DRAWS = 200;
/** Boards with no more squares than this that differ look like one: a piece
 * moved, added or changed. */
const ALIKE = 2;
/** With fewer first moves a mate in two or three is soon tried out. */
const LEAST_FIRST = 8;

const piecesOf = ({ rows }: ChessData): number =>
  rows.join("").replaceAll(".", "").length;

const isSame = (a: Step, b: Step) => a.from === b.from && a.to === b.to;

const checks = (b: Board): Step[] =>
  stepsOf(b, b.start, "white").filter((s) =>
    isChecked(b, after(b, b.start, s), "black"),
  );

function effortOf(data: unknown): number {
  const d = data as ChessData;
  const b = boardOf(d);
  return (
    2000 * (d.moves - 1) +
    150 * piecesOf(d) +
    20 * stepsOf(b, b.start, "white").length
  );
}

/** No game sets a puzzle whose own king is attacked. */
const isWhiteChecked = (data: ChessData): boolean => {
  const b = boardOf(data);
  return isChecked(b, b.start, "white");
};

/** The one first move that mates in exactly the moves of the level; else
 * null. */
function keyOf(data: ChessData): Step | null {
  if (levelProblem(data)) return null;
  const b = boardOf(data);
  // The shorter search first: it is cheap and ends most boards with a short
  // mate.
  if (b.limit > 1 && mateIn(b, b.start, b.limit - 1) !== null) return null;
  const found = keys(b, b.start, b.limit);
  return found !== "unknown" && found.length === 1 ? found[0] : null;
}

function without({ rows, moves }: ChessData, i: number): ChessData {
  const w = rows[0].length;
  const y = Math.floor(i / w);
  return {
    rows: rows.map((row, j) =>
      j === y ? `${row.slice(0, i % w)}.${row.slice((i % w) + 1)}` : row,
    ),
    moves,
  };
}

/** The board without the pieces that change neither the mate's first move nor
 * its length. */
function stripped(data: ChessData, key: Step): ChessData {
  const text = data.rows.join("");
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "." || text[i].toLowerCase() === "k") continue;
    const less = without(data, i);
    const other = keyOf(less);
    if (other && isSame(other, key)) return stripped(less, key);
  }
  return data;
}

/** A position with the kings and pieces of `recipe`, all on squares of their
 * own; null when it has more of a kind than a game gives. */
function drawn(next: () => number, recipe: Recipe): ChessData | null {
  const pick = (n: number) => Math.floor(next() * n);
  const side = SIZES[pick(SIZES.length)];
  const cells = Array<string>(side * side).fill(".");
  const put = (piece: string) => {
    // A pawn can't stand on the first or last row.
    const edge = piece.toLowerCase() === "p" ? side : 0;
    let at = edge + pick(cells.length - 2 * edge);
    while (cells[at] !== ".") at = edge + pick(cells.length - 2 * edge);
    cells[at] = piece;
  };
  put("K");
  put("k");
  for (const [[least, most], isWhite] of [
    [recipe.white, true],
    [recipe.black, false],
  ] as const) {
    const count = least + pick(most - least + 1);
    const has = new Map<string, number>();
    for (let i = 0; i < count; i++) {
      const kind = KINDS[pick(KINDS.length)];
      has.set(kind, (has.get(kind) ?? 0) + 1);
      if ((has.get(kind) ?? 0) > MOST[kind]) return null;
      put(isWhite ? kind.toUpperCase() : kind);
    }
  }
  // Two bishops of one side on squares of one colour take a new bishop.
  for (const bishop of ["B", "b"]) {
    const colours = cells.flatMap((piece, i) =>
      piece === bishop ? [((i % side) + Math.floor(i / side)) % 2] : [],
    );
    if (colours.length === 2 && colours[0] === colours[1]) return null;
  }
  const rows = Array.from({ length: side }, (_, y) =>
    cells.slice(y * side, (y + 1) * side).join(""),
  );
  return { rows, moves: recipe.moves };
}

/** Black's moves after White's `step`, and those of its king among them. */
function repliesTo(b: Board, step: Step) {
  const cells = after(b, b.start, step);
  const all = stepsOf(b, cells, "black");
  const king = kingOf(cells, "black");
  return { all, ofKing: all.filter((s) => s.from === king) };
}

/** What an aim asks of a board beside its mate. */
function suits(aim: Ranked, data: ChessData, key: Step): boolean {
  if (piecesOf(data) < LEAST_PIECES) return false;
  const b = boardOf(data);
  const given = checks(b);
  const isCheck = given.some((s) => isSame(s, key));
  if (aim === "easy") {
    if (!direct(data) || given.length < 2) return false;
    // A wrong check fails because the king steps away or the piece is taken,
    // which is seen at once; a piece put in between is not.
    return given.every((check) => {
      if (isSame(check, key)) return true;
      const { all, ofKing } = repliesTo(b, check);
      return ofKing.length > 0 || all.some((s) => s.to === check.to);
    });
  }
  // Not found by a glance: neither as the only check there is nor by taking
  // Black's queen or rook.
  if (stepsOf(b, b.start, "white").length < LEAST_FIRST) return false;
  if ((isCheck && given.length < 2) || "qr".includes(b.start[key.to]))
    return false;
  if (aim === "medium") {
    const squares = repliesTo(b, key).ofKing.length;
    return isCheck && squares >= 1 && squares <= 2;
  }
  return true;
}

/** The board as text, turned and mirrored: a pawn allows left and right to be
 * swapped and nothing else. */
function turned({ rows }: ChessData): string[] {
  const mirror = (of: readonly string[]) =>
    of.map((row) => [...row].reverse().join(""));
  const flip = (of: readonly string[]) => [...of].reverse();
  const cross = (of: readonly string[]) =>
    [...of[0]].map((_, x) => of.map((row) => row[x]).join(""));
  const sides = /p/i.test(rows.join(""))
    ? [rows, mirror(rows)]
    : [rows, cross(rows)].flatMap((of) =>
        [of, mirror(of)].flatMap((half) => [half, flip(half)]),
      );
  return sides.map((of) => of.join("/"));
}

/** A generator for one batch. */
export function maker(): Generator {
  /** The boards there are, each as its first text. */
  const boards: string[] = [];
  const isAlike = (data: ChessData): boolean =>
    turned(data).some((text) =>
      boards.some(
        (board) =>
          board.length === text.length &&
          [...text].filter((piece, i) => piece !== board[i]).length <= ALIKE,
      ),
    );
  const remember = (data: ChessData) => {
    boards.push(data.rows.join("/"));
  };

  return {
    make(next, aim) {
      const recipe = RECIPES[aim];
      for (let t = 0; t < DRAWS; t++) {
        const position = drawn(next, recipe);
        if (!position || levelProblem(position) || isWhiteChecked(position))
          continue;
        const key = keyOf(position);
        if (!key) continue;
        const data = stripped(position, key);
        if (isWhiteChecked(data) || !suits(aim, data, key)) continue;
        if (unique(data) !== "unique" || idle(data) || isAlike(data)) continue;
        remember(data);
        const b = boardOf(data);
        const text = data.rows.join("");
        return {
          data,
          effort: effortOf(data),
          prompt: PROMPTS[aim],
          facts: {
            side: data.rows.length,
            pieces: piecesOf(data),
            "black pieces": text.replace(/[^kqrbnp]/g, "").length,
            "first moves of White": stepsOf(b, b.start, "white").length,
            "moves that give check": checks(b).length,
            "squares of the king after the first move": repliesTo(b, key).ofKing
              .length,
          },
        };
      }
      return { no: "no mate that suits" };
    },
    same(data) {
      const d = data as ChessData;
      return canonical([d.moves, turned(d).sort()[0]]);
    },
    effortOf,
    known(data) {
      remember(data as ChessData);
    },
  };
}
