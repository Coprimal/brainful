import type { VerifyResult } from "./common.ts";

// The knight's rules without zod (Knight's Tour), for `knight.ts` (after its
// schema parse), the search in `knight-solve.ts` and the client's view, whose
// lazy chunk must not carry zod: the map parser, the level guard, where a walk
// can go on to and the check of a finished one.
//
// A level is a text map, one string per row (all rows the same length): `S`
// the knight's square, `.` a square, `#` no square. The knight moves as in
// chess, two squares straight and one to the side, over whatever is between.
// The level is solved when it has been on every square exactly once; it need
// not be able to come back to where it began.

export const MAX_SIDE = 6;

/** A level's `data` once it has passed `knight.ts`'s schema. */
export type KnightData = { rows: string[] };

/** Square i is (i % w, floor(i / w)). `near[i]`: a knight's move from i. */
export type Board = {
  w: number;
  h: number;
  open: boolean[];
  near: number[][];
  start: number;
  /** How many squares there are. */
  size: number;
};
/** The squares the knight has been on, in order, the start first. */
export type Walk = readonly number[];

const JUMPS = [
  [1, -2],
  [2, -1],
  [2, 1],
  [1, 2],
  [-1, 2],
  [-2, 1],
  [-2, -1],
  [-1, -2],
] as const;

/**
 * Why `data` is not a playable level, or null when it is. Whether a tour
 * exists takes a search, which is not run at verify. Never throws.
 */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows } = data as Record<string, unknown>;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_SIDE)
    return "size";
  if (!rows.every((r) => typeof r === "string")) return "not-text";
  const w = (rows[0] as string).length;
  if (w < 1 || w > MAX_SIDE) return "size";
  if (!rows.every((r) => (r as string).length === w)) return "not-rectangular";
  const text = rows.join("");
  if (!/^[S.#]*$/.test(text)) return "bad-character";
  if (text.split("S").length !== 2) return "starts";
  return text.includes(".") ? null : "no-square";
}

/** The board of a valid map (see `levelProblem`). */
export function boardOf({ rows }: KnightData): Board {
  const h = rows.length;
  const w = (rows[0] ?? "").length;
  const cells = [...rows.join("")];
  const open = cells.map((c) => c !== "#");
  return {
    w,
    h,
    open,
    // Clockwise from the top
    near: cells.map((_, i) =>
      JUMPS.flatMap(([dx, dy]) => {
        const x = (i % w) + dx;
        const y = Math.floor(i / w) + dy;
        const to = y * w + x;
        return open[i] && x >= 0 && y >= 0 && x < w && y < h && open[to]
          ? to
          : [];
      }),
    ),
    start: cells.indexOf("S"),
    size: open.filter(Boolean).length,
  };
}

/** The squares the knight can jump to now: a move away and not yet used. */
export const waysOn = (b: Board, walk: Walk): number[] =>
  (b.near[walk[walk.length - 1] ?? -1] ?? []).filter((i) => !walk.includes(i));

/** Whether a walk is a full tour. The first fault wins. */
export function check(b: Board, walk: Walk): VerifyResult {
  if (walk[0] !== b.start) return { ok: false, reason: "wrong-start" };
  for (let i = 1; i < walk.length; i++) {
    const to = walk[i] as number;
    if (!b.near[walk[i - 1] as number]?.includes(to))
      return { ok: false, reason: "not-a-knight-move" };
    if (walk.indexOf(to) < i) return { ok: false, reason: "square-twice" };
  }
  return walk.length === b.size
    ? { ok: true }
    : { ok: false, reason: "squares-left" };
}
