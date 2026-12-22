import {
  cellsOf,
  cover,
  isPicture,
  isTight,
  type PieceSet,
  type Placed,
  pieceProblem,
} from "../pieces.ts";
import type { VerifyResult } from "./common.ts";

// The patch rules without zod (Shapes): the level guard, a piece's turns, the
// replay of a placement and the check, for both `patch.ts` (after its schema
// parse) and the client view, whose lazy chunk must not carry zod.
//
// A level is an outline (`rows`: `#` to fill, `.` outside) and its pieces, in
// the same picture form. A placement turns a piece `rot` quarters clockwise
// and puts the top left corner of its box on cell (x, y). Together the pieces
// cover every `#` once and nothing else; no piece is ever mirrored.

/** The outline's most columns and rows. */
export const MAX_SIDE = 8;
/** One digit key each. */
export const MAX_PIECES = 9;

export type PatchData = PieceSet;

/** Why `data` is not a playable level, or null. Cheap; never throws. That the
 * pieces do fill the outline is proven by `pnpm levels:check`. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return "not-an-object";
  const { rows, pieces } = data as { rows?: unknown; pieces?: unknown };
  if (!isPicture(rows, MAX_SIDE)) return "bad-outline";
  if (!isTight(rows)) return "loose-outline";
  if (!Array.isArray(pieces) || pieces.length < 2 || pieces.length > MAX_PIECES)
    return "piece-count";
  let area = 0;
  for (const piece of pieces) {
    const problem = pieceProblem(piece);
    if (problem) return problem;
    area += cellsOf(piece).length;
  }
  return area === cellsOf(rows).length ? null : "area";
}

/** `verify` after parsing: every piece in place, so the outline is full. */
export function check(d: PatchData, place: readonly Placed[]): VerifyResult {
  // A review's board comes unparsed: a gap is no piece.
  if (place.length !== d.pieces.length || place.some((p) => !p))
    return { ok: false, reason: "piece-count" };
  const r = cover(d, place);
  return "on" in r ? { ok: true } : { ok: false, reason: r.reason };
}
