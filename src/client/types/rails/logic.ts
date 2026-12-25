import type { Dir } from "../../../core/iso.ts";
import { canWalk, topOf } from "../../../core/room.ts";
import {
  blocksOf,
  blockUnder,
  type State,
  type Yard,
} from "../../../core/types/rails-sim.ts";
import { adjacentDir } from "../../board/steps.ts";

// The pure part of the On Rails board. No DOM, no i18n.

/** The number of the block that a letter moves, or -1 for a step. */
export const blockOfLetter = (letter: string): number =>
  /^\d$/.test(letter) ? Number(letter) - 1 : -1;

/**
 * The move of a tapped item: a block goes, but one beside the walker is a cell
 * to step to, like any other, unless it is too high to climb. A tap on the
 * walker means the block under it.
 */
export function letterOn(
  yard: Yard,
  { at, gone }: State,
  id: string,
): string | undefined {
  const [kind, i] = id.split(" ");
  const blocks = blocksOf(yard, gone);
  const n =
    kind === "walker"
      ? blockUnder(yard, blocks, at)
      : kind === "block"
        ? Number(i)
        : -1;
  if (n < 0) return undefined;
  const cell = blocks[n]?.cell ?? -1;
  const step = adjacentDir(yard.w, yard.h, at, cell);
  const isStep =
    step !== null &&
    blockUnder(yard, blocks, cell) === n &&
    canWalk(topOf(yard, blocks, at), topOf(yard, blocks, cell));
  return isStep ? step : String(n + 1);
}

/** The way the walker looks: that of its last step; a ride keeps it. */
export const facingOf = (moves: string): Dir =>
  (moves.replace(/\d/g, "").slice(-1) || "D") as Dir;

/** The way of block `n` as numbers, from where it starts or back. */
export function wayOf({ rails, w }: Yard, n: number, isGone: boolean) {
  const stops = rails[n]?.stops ?? [];
  const [a, b] = [stops[0], stops[stops.length - 1]];
  if (!a || !b) return { x: 0, y: 0, z: 0 };
  const by = isGone ? -1 : 1;
  return {
    x: by * ((b.cell % w) - (a.cell % w)),
    y: by * (Math.floor(b.cell / w) - Math.floor(a.cell / w)),
    z: by * (b.z - a.z),
  };
}
