// The rules of the chess type (Checkmate) without zod, for `chess.ts` (after
// its schema parse), the search in `chess-solve.ts` and the client's view,
// whose lazy chunk must not carry zod: the level guard, the moves and checks.
//
// A level is a small board, one string per row, White at the bottom: `KQRBNP`
// White's pieces, `kqrbnp` Black's, `.` an empty square. White moves first and
// has to mate within `moves` moves of its own. The pieces move as in chess; a
// pawn goes one square at a time and turns into a queen on the last row. There
// is no castling and no taking in passing.

export const MIN_SIDE = 4;
export const MAX_SIDE = 6;
export const MAX_PIECES = 12;
export const MAX_MOVES = 3;

/** A level's `data` once it has passed `chess.ts`'s schema. */
export type ChessData = { rows: string[]; moves: number };

export type Side = "white" | "black";
/** What is on each square, row by row. */
export type Cells = readonly string[];
/** Square i is (i % w, floor(i / w)). */
export type Board = {
  w: number;
  h: number;
  start: Cells;
  /** How many moves White has. */
  limit: number;
};
export type Step = { from: number; to: number };
/** A move as handed in: from, to (squares counted row by row). */
export type Move = readonly [number, number];

type Way = readonly [number, number];
const STRAIGHT: readonly Way[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const SLANTED: readonly Way[] = [
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
];
const ROUND = [...STRAIGHT, ...SLANTED];
const JUMPS: readonly Way[] = [
  [1, -2],
  [2, -1],
  [2, 1],
  [1, 2],
  [-1, 2],
  [-2, 1],
  [-2, -1],
  [-1, -2],
];
/** The ways of each piece but the pawn; `far`: any number of squares. */
const WAYS: Record<string, { ways: readonly Way[]; far: boolean }> = {
  k: { ways: ROUND, far: false },
  q: { ways: ROUND, far: true },
  r: { ways: STRAIGHT, far: true },
  b: { ways: SLANTED, far: true },
  n: { ways: JUMPS, far: false },
};

export const sideOf = (piece: string): Side | null =>
  piece === "." ? null : piece < "a" ? "white" : "black";
export const otherSide = (side: Side): Side =>
  side === "white" ? "black" : "white";
/** Down the rows for Black, up for White. */
const ahead = (side: Side) => (side === "white" ? -1 : 1);

/** Why `data` is not a playable level, or null when it is. Whether there is a
 * mate takes a search, which is not run here. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows, moves } = data as Record<string, unknown>;
  const fits = (n: number) => n >= MIN_SIDE && n <= MAX_SIDE;
  if (!Array.isArray(rows) || !fits(rows.length)) return "size";
  if (!rows.every((r): r is string => typeof r === "string")) return "not-text";
  const w = rows[0]?.length ?? 0;
  if (!fits(w)) return "size";
  if (!rows.every((r) => r.length === w)) return "not-rectangular";
  const text = rows.join("");
  if (!/^[KQRBNPkqrbnp.]*$/.test(text)) return "bad-character";
  if (!Number.isInteger(moves) || (moves as number) < 1) return "moves";
  if ((moves as number) > MAX_MOVES) return "moves";
  if (text.replaceAll(".", "").length > MAX_PIECES) return "pieces";
  if (text.split("K").length !== 2 || text.split("k").length !== 2)
    return "kings";
  if (/p/i.test(`${rows[0]}${rows[rows.length - 1]}`)) return "pawn-row";
  // Black can't have left its king in check, nor the kings stand side by side.
  const b = boardOf(data as ChessData);
  return isChecked(b, b.start, "black") ? "black-in-check" : null;
}

/** The board of a valid level (see `levelProblem`). */
export const boardOf = ({ rows, moves }: ChessData): Board => ({
  w: rows[0]?.length ?? 0,
  h: rows.length,
  start: [...rows.join("")],
  limit: moves,
});

/** The square `way` leads to from square i, or -1 beside the board. */
function next(b: Board, i: number, [dx, dy]: Way): number {
  const x = (i % b.w) + dx;
  const y = Math.floor(i / b.w) + dy;
  return x < 0 || y < 0 || x >= b.w || y >= b.h ? -1 : y * b.w + x;
}

/** The squares the piece on `i` attacks, those of its own side too. */
export function attacks(b: Board, cells: Cells, i: number): number[] {
  const piece = cells[i] ?? ".";
  const side = sideOf(piece);
  if (!side) return [];
  const out: number[] = [];
  const kind = WAYS[piece.toLowerCase()];
  if (!kind) {
    for (const dx of [-1, 1]) {
      const to = next(b, i, [dx, ahead(side)]);
      if (to >= 0) out.push(to);
    }
    return out;
  }
  for (const way of kind.ways) {
    let to = next(b, i, way);
    while (to >= 0) {
      out.push(to);
      if (!kind.far || cells[to] !== ".") break;
      to = next(b, to, way);
    }
  }
  return out;
}

/** Where the king of `side` stands. */
export const kingOf = (cells: Cells, side: Side): number =>
  cells.indexOf(side === "white" ? "K" : "k");

/** Whether the king of `side` is attacked: looks out from the king, as every
 * piece but the pawn goes the same way there and back. */
export function isChecked(b: Board, cells: Cells, side: Side): boolean {
  const king = kingOf(cells, side);
  // A picture in the guide may have no king.
  if (king < 0) return false;
  const letter = (kind: string) =>
    side === "white" ? kind : kind.toUpperCase();
  for (const kind of ["r", "b", "n", "k"]) {
    const { ways, far } = WAYS[kind] ?? { ways: [], far: false };
    const [own, queen] = [letter(kind), letter(far ? "q" : kind)];
    for (const way of ways) {
      let to = next(b, king, way);
      while (far && to >= 0 && cells[to] === ".") to = next(b, to, way);
      if (to >= 0 && (cells[to] === own || cells[to] === queen)) return true;
    }
  }
  return [-1, 1].some((dx) => {
    const from = next(b, king, [dx, ahead(side)]);
    return from >= 0 && cells[from] === letter("p");
  });
}

/** The board after a move; a pawn on the last row is a queen. */
export function after(b: Board, cells: Cells, { from, to }: Step): Cells {
  const out = [...cells];
  const piece = out[from] ?? ".";
  const row = Math.floor(to / b.w);
  out[from] = ".";
  out[to] =
    piece === "P" && row === 0
      ? "Q"
      : piece === "p" && row === b.h - 1
        ? "q"
        : piece;
  return out;
}

/** Every move `side` can make: none that leaves its own king in check. The
 * order is part of the rules, as Black's answer depends on it: see
 * `answer` in chess-solve.ts. */
export function stepsOf(b: Board, cells: Cells, side: Side): Step[] {
  const out: Step[] = [];
  cells.forEach((piece, from) => {
    if (sideOf(piece) !== side) return;
    const isPawn = piece.toLowerCase() === "p";
    let to = attacks(b, cells, from).filter((i) => {
      const there = sideOf(cells[i] ?? ".");
      return isPawn ? there === otherSide(side) : there !== side;
    });
    if (isPawn) {
      const front = next(b, from, [0, ahead(side)]);
      if (front >= 0 && cells[front] === ".") to = [front, ...to];
    }
    for (const i of to) out.push({ from, to: i });
  });
  return out.filter((s) => !isChecked(b, after(b, cells, s), side));
}
