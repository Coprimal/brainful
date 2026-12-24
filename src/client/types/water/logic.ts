import type { Dir } from "../../../core/iso.ts";
import { replayRoom } from "../../../core/room.ts";
import { gameOf, type Pool, TURN } from "../../../core/types/water-sim.ts";

// The pure part of the Water Level board. No DOM, no i18n.

/** The way the walker looks after `moves`: that of its last step. */
export const facingOf = (moves: string): Dir =>
  ([...moves].reverse().find((m) => m !== TURN) ?? "D") as Dir;

/** How often a play has turned each valve, by its cell. */
export function turnsOf(pool: Pool, moves: string): Map<number, number> {
  const { states } = replayRoom(gameOf(pool), moves);
  const turns = new Map<number, number>();
  states.forEach(({ at }, i) => {
    if (moves[i] === TURN && i < states.length - 1)
      turns.set(at, (turns.get(at) ?? 0) + 1);
  });
  return turns;
}
