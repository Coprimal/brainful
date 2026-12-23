import type { Board, Move, PictureData, State } from "../picture.ts";

// The rules of the twist type (Turning Blocks) without zod, for `twist.ts`
// (after its schema parse) and the client's view, whose lazy chunk must not
// carry zod. The level guard, the shortest way and the check are picture.ts's.
//
// A turn moves the four cells of a 2x2 block on by a quarter turn round the
// point where they meet. Only the place of a color counts, never how it lies.
// A turn's name is the row and column of the block's upper left cell, then
// `+` for clockwise or `-` for back: `00+`, `12-`.

/** The cells of a block (`01`, or a turn of it), clockwise from the upper
 * left. */
export function blockOf(n: number, block: string): number[] {
  const at = Number(block[0]) * n + Number(block[1]);
  return [at, at + 1, at + n + 1, at + n];
}

/** The board after one turn. */
export function after(n: number, s: State, turn: Move): State {
  const cells = blockOf(n, turn);
  const back = turn[2] === "+" ? 3 : 1;
  const next = [...s];
  cells.forEach((at, k) => {
    next[at] = s[cells[(k + back) % 4] ?? at] ?? "";
  });
  return next.join("");
}

/** The board of a valid level (see picture.ts's `levelProblem`). */
export function boardOf({ rows, goal }: PictureData): Board {
  const n = rows.length;
  const low = Array.from({ length: n - 1 }, (_, i) => i);
  return {
    n,
    start: rows.join(""),
    goal: goal.join(""),
    moves: low.flatMap((y) =>
      low.flatMap((x): Move[] => [`${y}${x}+`, `${y}${x}-`]),
    ),
    after: (s, m) => after(n, s, m),
  };
}
