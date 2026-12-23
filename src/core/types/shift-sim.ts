import type { Board, Move, PictureData, State } from "../picture.ts";

// The rules of the shift type (Shifting Rows) without zod, for `shift.ts`
// (after its schema parse) and the client's view, whose lazy chunk must not
// carry zod. The level guard, the shortest way and the check are picture.ts's.
//
// A push moves a whole row or column on by one cell; what leaves on one side
// comes back on the other. A push's name is `r` or `c`, the row or column, then
// `+` for right or down or `-` for left or up: `r0+`, `c2-`.

/** The cells of a line (`r0`, `c2`, or a push of it), from its low end on. */
export function lineOf(n: number, line: string): number[] {
  const i = Number(line[1]);
  return Array.from({ length: n }, (_, k) =>
    line[0] === "r" ? i * n + k : k * n + i,
  );
}

/** The board after one push. */
export function after(n: number, s: State, push: Move): State {
  const cells = lineOf(n, push);
  const back = push[2] === "+" ? n - 1 : 1;
  const next = [...s];
  cells.forEach((at, k) => {
    next[at] = s[cells[(k + back) % n] ?? at] ?? "";
  });
  return next.join("");
}

/** The board of a valid level (see picture.ts's `levelProblem`). */
export function boardOf({ rows, goal }: PictureData): Board {
  const n = rows.length;
  return {
    n,
    start: rows.join(""),
    goal: goal.join(""),
    moves: ["r", "c"].flatMap((k) =>
      rows.flatMap((_, i): Move[] => [`${k}${i}+`, `${k}${i}-`]),
    ),
    after: (s, m) => after(n, s, m),
  };
}
