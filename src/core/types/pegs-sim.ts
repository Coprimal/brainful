import type { VerifyResult } from "./common.ts";

// The rules of the pegs type (Last Peg) without zod, for `pegs.ts` (after its
// schema parse), the search in `pegs-solve.ts` and the client's view, whose
// lazy chunk must not carry zod: the level guard, the jumps and the check.
//
// A level is a text map, one string per row (all rows the same length): `o` a
// peg, `.` a hole, `#` no board. A peg jumps over the peg beside it (up, down,
// left or right) into the empty hole behind, and the one jumped over is taken
// off. The level is solved when a single peg is left, wherever it stands.

export const MIN_SIDE = 3;
export const MAX_SIDE = 7;
export const MIN_PEGS = 3;
export const MAX_PEGS = 12;

/** A level's `data` once it has passed `pegs.ts`'s schema. */
export type PegsData = { rows: string[] };

/** From a hole, over the one beside it, to the one behind (cell indices). */
export type Jump = { from: number; over: number; to: number };
/** Cell i is (i % w, floor(i / w)). */
export type Board = {
  w: number;
  h: number;
  /** Whether the board has a hole there (with a peg in it or not). */
  open: boolean[];
  /** The start. */
  pegs: Pegs;
  /** Every jump the outline allows, cell by cell. */
  jumps: Jump[];
};
/** Which cells hold a peg. */
export type Pegs = readonly boolean[];
/** A jump as handed in: from, to (cells counted row by row). */
export type Move = readonly [number, number];

const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** Why `data` is not a playable level, or null when it is. Whether it can be
 * finished takes a search, which is not run at verify. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows } = data as Record<string, unknown>;
  const fits = (n: number) => n >= MIN_SIDE && n <= MAX_SIDE;
  if (!Array.isArray(rows) || !fits(rows.length)) return "size";
  if (!rows.every((r): r is string => typeof r === "string")) return "not-text";
  const w = rows[0]?.length ?? 0;
  if (!fits(w)) return "size";
  if (!rows.every((r) => r.length === w)) return "not-rectangular";
  const text = rows.join("");
  if (!/^[o.#]*$/.test(text)) return "bad-character";
  const pegs = text.split("o").length - 1;
  return pegs < MIN_PEGS || pegs > MAX_PEGS ? "pegs" : null;
}

/** The board of a valid map (see `levelProblem`). */
export function boardOf({ rows }: PegsData): Board {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const cells = [...rows.join("")];
  const open = cells.map((c) => c !== "#");
  const jumps = cells.flatMap((_, from) =>
    SIDES.flatMap(([dx, dy]): Jump[] => {
      const x = (from % w) + 2 * dx;
      const y = Math.floor(from / w) + 2 * dy;
      if (x < 0 || y < 0 || x >= w || y >= h) return [];
      const over = from + dy * w + dx;
      const to = y * w + x;
      return open[from] && open[over] && open[to] ? [{ from, over, to }] : [];
    }),
  );
  return { w, h, open, pegs: cells.map((c) => c === "o"), jumps };
}

/** The jumps that can be made now. */
export const waysOn = (b: Board, pegs: Pegs): Jump[] =>
  b.jumps.filter((j) => pegs[j.from] && pegs[j.over] && !pegs[j.to]);

export const after = (pegs: Pegs, j: Jump): Pegs =>
  pegs.map((on, i) =>
    i === j.to ? true : i === j.from || i === j.over ? false : on,
  );

export const countOf = (pegs: Pegs): number => pegs.filter(Boolean).length;

/** Whether the moves leave a single peg. The first fault wins. */
export function check(b: Board, moves: readonly Move[]): VerifyResult {
  let pegs = b.pegs;
  for (const [from, to] of moves) {
    const j = waysOn(b, pegs).find((q) => q.from === from && q.to === to);
    if (!j) return { ok: false, reason: "not-a-jump" };
    pegs = after(pegs, j);
  }
  return countOf(pegs) === 1
    ? { ok: true }
    : { ok: false, reason: "pegs-left" };
}
