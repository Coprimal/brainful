import { canWalk, topOf } from "../../../core/room.ts";
import {
  crateUnder,
  gameOf,
  type Loft,
  type State,
  toggle,
} from "../../../core/types/bubble-sim.ts";
import { adjacentDir, type Dir } from "../../board/steps.ts";

// The pure part of the Bubbles board. No DOM, no i18n.

/** The crate whose bubble a letter blows or pops, or -1 for a step. */
export const crateOfLetter = (letter: string): number =>
  /^\d$/.test(letter) ? Number(letter) - 1 : -1;

/**
 * The step that a tap on crate n is: it stands beside the walker, who can push
 * or climb it. Null: the tap is for its bubble.
 */
function stepTo(loft: Loft, { at, crates }: State, n: number): Dir | null {
  const cell = crates[n]?.cell ?? -1;
  const dir = adjacentDir(loft.w, loft.h, at, cell);
  if (!dir) return null;
  const [from, to] = [topOf(loft, crates, at), topOf(loft, crates, cell)];
  return canWalk(from, to) ? dir : null;
}

/**
 * The move of a tapped item: a crate gets its bubble or loses it, but one
 * beside the walker is a cell to step to, like any other. A side of that one
 * ("side n") does it there.
 */
export function letterOn(
  loft: Loft,
  state: State,
  id: string,
): string | undefined {
  const [kind, i] = id.split(" ");
  const n = Number(i);
  if (kind === "side") return String(n + 1);
  if (kind !== "crate") return undefined;
  return stepTo(loft, state, n) ?? String(n + 1);
}

/** The crates whose bubble can come, or pop. */
export const liftable = (loft: Loft, state: State): number[] =>
  [...state.crates.keys()].filter((n) => toggle(loft, state, n) !== null);

/** The crates whose top is a step. */
export const besideOf = (loft: Loft, state: State): number[] =>
  [...state.crates.keys()].filter((n) => stepTo(loft, state, n) !== null);

/** The way that a tap on the top of crate n pushes it, or null. */
export function pushOf(loft: Loft, state: State, n: number): Dir | null {
  const dir = stepTo(loft, state, n);
  if (!dir) return null;
  const step = gameOf(loft, false)
    .moves(state)
    .find((m) => m.letter === dir);
  const isPushed = step?.state.crates[n]?.cell !== state.crates[n]?.cell;
  return isPushed ? dir : null;
}

/** The crate that has another one on it, so that the bubble of n can't come. */
export function heldBy(loft: Loft, { crates, up }: State, n: number): number {
  const isFree = crateUnder(loft, crates, crates[n]?.cell ?? -1) === n;
  return isFree ? up : n;
}

/** The way the walker looks: that of its last step. */
export const facingOf = (moves: string): Dir =>
  (moves.replace(/\d/g, "").slice(-1) || "D") as Dir;
