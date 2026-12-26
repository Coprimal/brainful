import { type Boxed, canWalk, topOf } from "../../../core/room.ts";
import {
  gameOf,
  rewind,
  type State,
  type Stay,
  type Yard,
} from "../../../core/types/rewind-sim.ts";
import type { Spot } from "../../board/isoTurn.ts";
import { adjacentDir, type Dir } from "../../board/steps.ts";

// The pure part of the Rewind board. No DOM, no i18n.

/** The crate that a letter sends back, or -1 for a step. */
export const crateOfLetter = (letter: string): number =>
  /^\d$/.test(letter) ? Number(letter) - 1 : -1;

/** The step to a cell beside the walker, who can push or climb what is there. */
function stepTo(yard: Yard, { at, crates }: State, cell: number): Dir | null {
  const dir = adjacentDir(yard.w, yard.h, at, cell);
  if (!dir) return null;
  const [from, to] = [topOf(yard, crates, at), topOf(yard, crates, cell)];
  return canWalk(from, to) ? dir : null;
}

/** Whether crate n goes back now, or why not. */
export function stayOf(yard: Yard, state: State, n: number): Stay | null {
  const next = rewind(yard, state, n);
  return typeof next === "string" ? next : null;
}

/** What stands for crate n on the board: itself, or the copy at its old place. */
type Kind = "crate" | "copy";

const placeOf = (state: State, kind: Kind, n: number): Boxed | null => {
  const crate = state.crates[n];
  return (kind === "crate" ? crate : crate?.was) ?? null;
};

/** The step that a tap on the top of a crate or a copy is, or null. */
export function besideOf(
  yard: Yard,
  state: State,
  kind: Kind,
  n: number,
): Dir | null {
  const place = placeOf(state, kind, n);
  return place && stepTo(yard, state, place.cell);
}

/**
 * The move of a tapped item: a crate or the copy at its old place sends it
 * back, but one beside the walker is a cell to step to, like any other. A side
 * of that one ("side n") sends it back.
 */
export function letterOn(
  yard: Yard,
  state: State,
  id: string,
): string | undefined {
  const [kind, i] = id.split(" ");
  const n = Number(i);
  if (kind === "side") return String(n + 1);
  if (kind !== "crate" && kind !== "copy") return undefined;
  return besideOf(yard, state, kind, n) ?? String(n + 1);
}

/** The way that a tap on the top of crate n pushes it, or null. */
export function pushOf(yard: Yard, state: State, n: number): Dir | null {
  const dir = besideOf(yard, state, "crate", n);
  if (!dir) return null;
  const step = gameOf(yard, false)
    .moves(state)
    .find((m) => m.letter === dir);
  const isPushed = step?.state.crates[n]?.cell !== state.crates[n]?.cell;
  return isPushed ? dir : null;
}

/** The crate that the last move sent back, and where from; null: a step. */
export type Back = { n: number; from: Boxed };

export function backOf(moves: string, before: State | null): Back | null {
  const n = crateOfLetter(moves.slice(-1));
  const from = before?.crates[n];
  return from ? { n, from } : null;
}

/** The way back, as the `via` of a piece: up first, then over. */
export function viaOf(w: number, { from }: Back, to: Boxed): Spot[] {
  const x = (from.cell % w) - (to.cell % w);
  const y = Math.floor(from.cell / w) - Math.floor(to.cell / w);
  const start = { x, y, z: from.z - to.z };
  return start.z === 0 ? [start] : [start, { x, y, z: 0 }];
}

/** The way the walker looks: that of its last step. */
export const facingOf = (moves: string): Dir =>
  (moves.replace(/\d/g, "").slice(-1) || "D") as Dir;
