import type { Maze } from "../../../core/types/maze-sim.ts";

// What a gate shows at a number of the clock; all else of the board's logic is
// in board/maze.ts. No DOM, no i18n.

/** A gate as it is while the clock shows one number. */
export type Gate = {
  /** What the clock shows while the gate is open: "0–4", or "6+". */
  label: string;
  isOpen: boolean;
  /** Steps until it shuts or opens, null when no step changes it any more. */
  left: number | null;
};

/**
 * The gate of the core's numbers, for who looks at the clock. The core counts
 * the step that enters, which is one more than the clock shows before it: a
 * gate `until` n is open while the clock shows less than n, a gate `from` n
 * once it shows n - 1. Null when neither number is there (-1).
 */
export function gateOf(
  { until, from }: { until: number; from: number },
  clock: number,
): Gate | null {
  if (until > 0) {
    const isOpen = clock < until;
    return {
      label: until > 1 ? `0–${until - 1}` : "0",
      isOpen,
      left: isOpen ? until - clock : null,
    };
  }
  if (from > 0) {
    const isOpen = clock >= from - 1;
    return {
      label: `${from - 1}+`,
      isOpen,
      left: isOpen ? null : from - 1 - clock,
    };
  }
  return null;
}

/** The gate on cell `i`, or null. */
export const gateAt = (maze: Maze, i: number, clock: number): Gate | null =>
  gateOf({ until: maze.until[i] ?? -1, from: maze.from[i] ?? -1 }, clock);
