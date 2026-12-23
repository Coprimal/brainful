import type { VerifyResult } from "./common.ts";

// The rules of the swap type (Trading Places) without zod, for `swap.ts`
// (after its schema parse) and the client's view, whose lazy chunk must not
// carry zod: the level guard, the moves, the shortest way and the check.
//
// A level is two text maps of the same outline, one string per row: the start
// and the goal. `a` and `b` are the two kinds of pieces, `.` an empty cell,
// `#` no board. A piece goes to the empty cell beside it (up, down, left or
// right), or jumps straight over one piece of either kind into the empty cell
// behind. No piece is ever taken.

export const MIN_CELLS = 3;
export const MAX_CELLS = 13;
export const MAX_SIDE = 7;
/** Empty cells. */
export const MAX_GAPS = 2;
export const MAX_MOVES = 300;
/** Easy: at most this many moves. */
export const EASY_MOVES = 6;

/** A level's `data` once it has passed `swap.ts`'s schema. */
export type SwapData = { rows: string[]; goal: string[] };

/** What stands in each cell, row by row: `a`, `b`, `.` or `#`. */
export type State = string;
/** From a cell to an empty one (cell indices, row by row). */
export type Step = { from: number; to: number };
/** A move as handed in. */
export type Move = readonly [number, number];
export type Board = {
  w: number;
  h: number;
  open: boolean[];
  start: State;
  goal: State;
  /** Every move the outline allows; `over`: the cell jumped over, or -1. */
  steps: (Step & { over: number })[];
};

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

const isMap = (rows: unknown): rows is string[] =>
  Array.isArray(rows) &&
  rows.length >= 1 &&
  rows.length <= MAX_SIDE &&
  rows.every(
    (r) =>
      typeof r === "string" &&
      r.length >= 1 &&
      r.length <= MAX_SIDE &&
      r.length === rows[0].length &&
      /^[ab.#]*$/.test(r),
  );

const countOf = (s: State, c: string) => s.split(c).length - 1;

/** Why `data` is not a playable level, or null when it is. Whether the goal
 * can be reached takes a search, which is not run at verify. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows, goal } = data as Record<string, unknown>;
  if (!isMap(rows) || !isMap(goal)) return "bad-map";
  if (rows.length !== goal.length || rows[0]?.length !== goal[0]?.length)
    return "other-outline";
  const [from, to] = [rows.join(""), goal.join("")];
  if ([...from].some((c, i) => (c === "#") !== (to[i] === "#")))
    return "other-outline";
  const cells = from.length - countOf(from, "#");
  if (cells < MIN_CELLS || cells > MAX_CELLS) return "size";
  const gaps = countOf(from, ".");
  if (gaps < 1 || gaps > MAX_GAPS) return "gaps";
  if (countOf(from, "a") < 1 || countOf(from, "b") < 1) return "one-kind";
  if (["a", "b", "."].some((c) => countOf(from, c) !== countOf(to, c)))
    return "other-pieces";
  return from === to ? "solved" : null;
}

/** The board of a valid level (see `levelProblem`). */
export function boardOf({ rows, goal }: SwapData): Board {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const start = rows.join("");
  const open = [...start].map((c) => c !== "#");
  const steps = open.flatMap((_, from) =>
    SIDES.flatMap(([dx, dy]) =>
      [1, 2].flatMap((n) => {
        const x = (from % w) + n * dx;
        const y = Math.floor(from / w) + n * dy;
        if (x < 0 || y < 0 || x >= w || y >= h) return [];
        const to = y * w + x;
        const over = n === 2 ? from + dy * w + dx : -1;
        const fits = open[from] && open[to] && (over < 0 || open[over]);
        return fits ? [{ from, to, over }] : [];
      }),
    ),
  );
  return { w, h, open, start, goal: goal.join(""), steps };
}

/** The moves that can be made now. */
export const waysOn = (b: Board, s: State): Step[] =>
  b.steps.filter(
    ({ from, to, over }) =>
      s[to] === "." && s[from] !== "." && (over < 0 || s[over] !== "."),
  );

export function after(s: State, { from, to }: Step): State {
  const cells = [...s];
  cells[to] = cells[from] ?? ".";
  cells[from] = ".";
  return cells.join("");
}

/** The fewest moves from `s` to the goal, or null when there is no way. It
 * looks at every arrangement at most once: 36,036 on the largest board. */
export function shortest(b: Board, s: State): Step[] | null {
  const came = new Map<State, { s: State; m: Step } | null>([[s, null]]);
  let edge = [s];
  while (edge.length > 0 && !came.has(b.goal)) {
    const next: State[] = [];
    for (const p of edge)
      for (const m of waysOn(b, p)) {
        const q = after(p, m);
        if (came.has(q)) continue;
        came.set(q, { s: p, m });
        next.push(q);
      }
    edge = next;
  }
  if (!came.has(b.goal)) return null;
  const way: Step[] = [];
  for (let c = came.get(b.goal); c; c = came.get(c.s)) way.unshift(c.m);
  return way;
}

/** Whether the moves bring the pieces to the goal. The first fault wins. */
export function check(b: Board, moves: readonly Move[]): VerifyResult {
  let s = b.start;
  for (const [from, to] of moves) {
    const m = waysOn(b, s).find((q) => q.from === from && q.to === to);
    if (!m) return { ok: false, reason: "not-a-move" };
    s = after(s, m);
  }
  return s === b.goal ? { ok: true } : { ok: false, reason: "not-the-goal" };
}
