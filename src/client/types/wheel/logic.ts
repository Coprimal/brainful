import type { Dir } from "../../../core/iso.ts";
import { canWalk, replayRoom, WELL } from "../../../core/room.ts";
import {
  gameOf,
  type Hall,
  heightsOf,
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
 * The move of a tap on turntable `n`: it turns, but an arm or the middle beside
 * the walker is a cell to step to, like any other, unless it is too high to
 * climb. `cell`: that of the arm or the middle, or -1.
 */
export function letterOn(
  hall: Hall,
  { at, turns }: State,
  n: number,
  cell: number,
): string {
  const step = cell < 0 ? null : adjacentDir(hall.w, hall.h, at, cell);
  const highs = heightsOf(hall, turns);
  const isStep = canWalk(highs[at] ?? WELL, highs[cell] ?? WELL);
  return step && isStep ? step : String(n + 1);
}
