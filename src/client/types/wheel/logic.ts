import type { Dir } from "../../../core/iso.ts";
import { replayRoom } from "../../../core/room.ts";
import {
  gameOf,
  type Hall,
  type State,
  wheelAt,
} from "../../../core/types/wheel-sim.ts";
import { adjacentDir } from "../../board/steps.ts";

// The pure part of the Turntable board. No DOM, no i18n.

/** The number of the turntable that a letter turns, or -1 for a step. */
export const wheelOf = (letter: string): number =>
  /^\d$/.test(letter) ? Number(letter) - 1 : -1;

const NEXT = { U: "R", R: "D", D: "L", L: "U" } as const;

/** The way the walker looks: that of its last step, turned with its floor. */
export function facingOf(hall: Hall, moves: string): Dir {
  const { states } = replayRoom(gameOf(hall), moves);
  let dir: Dir = "D";
  for (const [i, { at }] of states.slice(0, -1).entries()) {
    const letter = moves[i] as string;
    const n = wheelOf(letter);
    if (n < 0) dir = letter as Dir;
    else if (wheelAt(hall, at) === n) dir = NEXT[dir];
  }
  return dir;
}

/**
 * The move of a tap on turntable `n`: it turns, but the arm beside the walker
 * is a cell to step to, like any other. `cell`: that of the arm, or -1.
 */
export const letterOn = (
  { w, h }: Hall,
  { at }: State,
  n: number,
  cell: number,
): string => (cell < 0 ? null : adjacentDir(w, h, at, cell)) ?? String(n + 1);
