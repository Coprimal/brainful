import { beside, DIRS } from "../../../core/room.ts";
import {
  type Dir,
  press,
  type Stage,
  type State,
} from "../../../core/types/twins-sim.ts";

// The pure part of the Twins board. No DOM, no i18n.

/**
 * The press a tap on `cell` means: the way in which it lies beside a walker.
 * Beside two of them in different ways it is the one that takes a walker
 * there, then the one everybody went before (`last`); else null.
 */
export function letterOn(
  stage: Stage,
  { walkers }: State,
  cell: number,
  last = "",
): Dir | null {
  const near = DIRS.filter((dir) =>
    walkers.some((o) => beside(stage, o.cell, dir) === cell),
  );
  const open = near.filter((dir) => {
    const { walkers: next, went } = press(stage, walkers, dir);
    return next.some((o, i) => went[i] && o.cell === cell);
  });
  const ways = open.length > 0 ? open : near;
  return (
    (ways.length === 1 ? ways[0] : ways.find((dir) => dir === last)) ?? null
  );
}

/** Who was held back by the last of `moves`, `before` being the state then. */
export const heldBack = (
  stage: Stage,
  before: State | null,
  moves: string,
): boolean[] =>
  before
    ? press(stage, before.walkers, moves.slice(-1) as Dir).went.map((w) => !w)
    : [];
