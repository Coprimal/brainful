import type { Dir } from "../../../core/iso.ts";
import { replayRoom } from "../../../core/room.ts";
import {
  COLORS,
  floorOf,
  gameOf,
  type Hall,
  isPressed,
  type State,
} from "../../../core/types/lift-sim.ts";
import { adjacentDir } from "../../board/steps.ts";

// The pure part of the Lifts board. No DOM, no i18n.

/** The way that a step onto the cell of crate n pushes it, or null. */
export function pushOf(hall: Hall, state: State, n: number): Dir | null {
  const { cell } = state.crates[n] ?? {};
  if (cell === undefined) return null;
  const dir = adjacentDir(hall.w, hall.h, state.at, cell);
  const step = gameOf(hall)
    .moves(state)
    .find((m) => m.letter === dir);
  return step && step.state.crates[n]?.cell !== cell ? dir : null;
}

/** By how many steps the floor of each cell moved after the last step. */
export function movedOf(
  hall: Hall,
  state: State,
  before: State | null,
): number[] {
  const was = before && floorOf(hall, before);
  return floorOf(hall, state).map((z, cell) =>
    was ? z - (was[cell] ?? z) : 0,
  );
}

/** What the last step did to the lifts of each color: up, down or nothing. */
export const changesOf = (
  hall: Hall,
  state: State,
  before: State | null,
): { color: (typeof COLORS)[number]; isUp: boolean }[] =>
  hall.pairs.flatMap((pair, i) => {
    const isUp = isPressed(pair, state);
    const color = COLORS[i];
    const isSame = !before || isPressed(pair, before) === isUp;
    return isSame || !color ? [] : [{ color, isUp }];
  });

/** The crate that the last step pushed, or -1. */
export const pushedOf = (state: State, before: State | null): number =>
  state.crates.findIndex((c, i) => before && c.cell !== before.crates[i]?.cell);

/** The way the walker looks: that of its last step. */
export const facingOf = (moves: string): Dir => (moves.slice(-1) || "D") as Dir;

/** The state before the last of `moves`, for the guide. */
export const beforeOf = (hall: Hall, moves: string): State | null =>
  replayRoom(gameOf(hall), moves).states.at(-2) ?? null;
