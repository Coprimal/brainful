import type { Dir } from "../../../core/iso.ts";
import type { Yard } from "../../../core/types/rails-sim.ts";

// The pure part of the On Rails board. No DOM, no i18n.

/** The number of the block that a letter moves, or -1 for a step. */
export const blockOfLetter = (letter: string): number =>
  /^\d$/.test(letter) ? Number(letter) - 1 : -1;

/** The move of a tapped item: a block, under the walker or not, always goes. */
export function letterOn(id: string): string | undefined {
  const [kind, n] = id.split(" ");
  return kind === "block" ? String(Number(n) + 1) : undefined;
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
