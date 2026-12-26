import {
  type Era,
  jump,
  type Place,
  type State,
} from "../../../core/types/eras-sim.ts";
import { adjacentDir, type Dir } from "../../board/steps.ts";

// The pure part of the Then and Now board, beyond board/room.ts: what a tap
// means, why a jump is refused, and what the last move did. No DOM, no i18n.

export const otherEra = (era: Era): Era => (era === "then" ? "now" : "then");

/**
 * The move of a tap on `cell` of the board of `era`: anywhere on the other
 * time's board a jump, beside the walker a step or a push, else none. The move
 * may still be refused.
 */
export function letterOfTap(
  { w, h }: Pick<Place, "w" | "h">,
  state: Pick<State, "era" | "at">,
  era: Era,
  cell: number,
): Dir | "J" | null {
  return era === state.era ? adjacentDir(w, h, state.at, cell) : "J";
}

/** What stands in the way of a jump, with the time where the crate is. */
export type NoJump = "wall" | "tree" | "crate-then" | "crate-now";

/** Why one can't jump now, or null when one can. */
export function whyNoJump(place: Place, state: State): NoJump | null {
  const r = jump(place, state);
  if (!("reason" in r)) return null;
  return r.reason === "crate" ? `crate-${otherEra(state.era)}` : r.reason;
}

/** The way the walker looks: where it last went, a jump does not turn it. */
export const facingOf = (moves: string): Dir =>
  (moves.replaceAll("J", "").at(-1) ?? "D") as Dir;

/**
 * What the last move did beyond a step: `jumped` to the other time, or `remade`
 * the present by a push in the past.
 */
export function lastDeed(
  moves: string,
  before: State | undefined,
  after: State,
): "jumped" | "remade" | null {
  if (moves.endsWith("J")) return "jumped";
  const isMoved = before?.then.some((c, k) => c !== after.then[k]);
  return isMoved ? "remade" : null;
}
