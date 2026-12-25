import type { Dir } from "../../../core/iso.ts";
import type { State } from "../../../core/types/sink-sim.ts";

// The pure part of the Soft Ground board. No DOM, no i18n.

/** The way the walker looks after `moves`: that of its last step. */
export const facingOf = (moves: string): Dir => (moves.at(-1) ?? "D") as Dir;

/** How high the cell just left is now, or null when it did not sink. */
export function sankTo({ high }: State, before: State | null): number | null {
  const now = before ? high[before.at] : undefined;
  return before && now !== undefined && now < (before.high[before.at] ?? 0)
    ? now
    : null;
}
