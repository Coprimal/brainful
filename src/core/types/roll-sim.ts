import type { VerifyResult } from "./common.ts";

// The die's rules without zod (Rolling Die): the map parser, the level guard,
// one roll and the replay, for `roll.ts` (after its schema parse), the search
// in `roll-solve.ts` and the client's view, whose lazy chunk must not carry
// zod.
//
// A level is a text map, one string per row (all rows the same length): `S`
// where the die starts, `.` floor, `#` no floor, a digit 1 to 6 a mark. The
// die rolls over an edge onto the next cell. Its opposite faces add up to 7,
// and it starts with 1 on top, 2 to the north and 3 to the east. A mark is met
// once the die lies on it with that number on top, and it stays met. The level
// is solved when every mark is met.

export const MIN_SIDE = 2;
export const MAX_SIDE = 6;
export const MAX_MARKS = 3;
export const MAX_MOVES = 200;

export const DIRS = ["U", "D", "L", "R"] as const;
export type Dir = (typeof DIRS)[number];

/** A level's `data` once it has passed `roll.ts`'s schema. */
export type RollData = { rows: string[] };

/** The fixed part of a level: cell i is (i % w, floor(i / w)). */
export type Board = {
  w: number;
  h: number;
  walls: boolean[];
  marks: { at: number; n: number }[];
  start: number;
};

/** The faces that are told apart: top, north and east. The bottom, south and
 * west are 7 less these. */
export type Die = { top: number; north: number; east: number };
/** The moving part; `met` says it for each mark, in the order of `marks`. */
export type State = { at: number; die: Die; met: readonly boolean[] };

export const FIRST: Die = { top: 1, north: 2, east: 3 };

const DX: Record<Dir, number> = { U: 0, D: 0, L: -1, R: 1 };
const DY: Record<Dir, number> = { U: -1, D: 1, L: 0, R: 0 };

/** The die after one roll: the side it rolls away from comes on top. */
export function turn({ top, north, east }: Die, dir: Dir): Die {
  switch (dir) {
    case "U":
      return { top: 7 - north, north: top, east };
    case "D":
      return { top: north, north: 7 - top, east };
    case "L":
      return { top: east, north, east: 7 - top };
    case "R":
      return { top: 7 - east, north, east: top };
  }
}

/** Why `data` is not a playable level, or null when it is. Whether every mark
 * can be met takes a search, which is not run at verify. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows } = data as Record<string, unknown>;
  if (!Array.isArray(rows)) return "no-rows";
  if (rows.length < MIN_SIDE || rows.length > MAX_SIDE) return "row-count";
  const [head] = rows;
  if (typeof head !== "string") return "bad-row";
  const w = head.length;
  if (w < MIN_SIDE || w > MAX_SIDE) return "column-count";
  if (!rows.every((r) => typeof r === "string" && r.length === w))
    return "bad-row";
  const cells = rows.join("");
  if (!/^[S.#1-6]*$/.test(cells)) return "bad-cell";
  if (cells.split("S").length !== 2) return "one-start";
  const marks = cells.replace(/[^1-6]/g, "").length;
  if (marks < 1 || marks > MAX_MARKS) return "mark-count";
  return null;
}

export function parseBoard(data: unknown): Board | null {
  if (levelProblem(data)) return null;
  const { rows } = data as RollData;
  const cells = [...rows.join("")];
  return {
    w: rows[0]?.length ?? 0,
    h: rows.length,
    walls: cells.map((c) => c === "#"),
    marks: cells.flatMap((c, at) =>
      c >= "1" && c <= "6" ? [{ at, n: Number(c) }] : [],
    ),
    start: cells.indexOf("S"),
  };
}

export const startOf = (board: Board): State => ({
  at: board.start,
  die: FIRST,
  met: board.marks.map(() => false),
});

/** The state after a roll `dir`, or null where there is no floor. */
export function step(board: Board, state: State, dir: Dir): State | null {
  const x = (state.at % board.w) + DX[dir];
  const y = Math.floor(state.at / board.w) + DY[dir];
  if (x < 0 || y < 0 || x >= board.w || y >= board.h) return null;
  const at = y * board.w + x;
  if (board.walls[at]) return null;
  const die = turn(state.die, dir);
  const met = state.met.map((done, k) => {
    const mark = board.marks[k];
    return done || (mark?.at === at && mark.n === die.top);
  });
  return { at, die, met };
}

export const isSolved = (state: State) => state.met.every(Boolean);

/** The state after `moves`, or null when one of them can't be made. */
export function replay(board: Board, moves: string): State | null {
  if (moves.length > MAX_MOVES) return null;
  let state = startOf(board);
  for (const c of moves) {
    if (!(DIRS as readonly string[]).includes(c)) return null;
    const next = step(board, state, c as Dir);
    if (!next) return null;
    state = next;
  }
  return state;
}

export function check(board: Board, moves: string): VerifyResult {
  const end = replay(board, moves);
  if (!end) return { ok: false, reason: "bad-move" };
  return isSolved(end) ? { ok: true } : { ok: false, reason: "mark-left" };
}
