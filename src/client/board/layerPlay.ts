import {
  after,
  backOf,
  check,
  MAX_TURNS,
  type Turn as Move,
  type Solid,
} from "../../core/layers.ts";
import { movesOf, type Turn } from "./turns.ts";

// The pure part of a play on a solid whose layers turn (useLayers.ts): the
// turns made are the one source of truth. No DOM, no i18n.

/** What a type hands in to be played. */
export type Puzzle = {
  solid: Solid;
  start: string;
  /** A shortest way from a position, or null when it is too far to see. */
  wayHome: (s: string) => Move[] | null;
};

export const stateAfter = ({ solid, start }: Puzzle, turns: readonly Turn[]) =>
  movesOf(turns).reduce((s, m) => after(solid, s, m), start);

/** The moves without those that undo each other: what is handed in, and the
 * way back when no other is seen. */
export function shortened(turns: readonly Turn[]): Move[] {
  const out: Move[] = [];
  for (const m of movesOf(turns))
    if (out.at(-1) === backOf(m)) out.pop();
    else out.push(m);
  return out;
}

export const fits = (turns: readonly Turn[]): boolean =>
  shortened(turns).length <= MAX_TURNS;

const turnOf = (m: Move): Turn => ({
  on: m.slice(0, -1),
  by: m.endsWith("+") ? 1 : -1,
});

/** A review's turns, only when verify accepts them; else none. */
export function reviewTurns(
  { solid, start }: Puzzle,
  submission: unknown,
): Turn[] {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves) || !check(solid, start, moves).ok) return [];
  return moves.map(turnOf);
}

/** The next turn of a hint; null: go back to the start, too many by now.
 * `way`: a shortest one from here, or null when it is too far to see. */
export function hintOf(
  turns: readonly Turn[],
  way: readonly Move[] | null,
): Turn | null {
  const made = shortened(turns);
  if (way && made.length + way.length > MAX_TURNS) return null;
  // Too far to see: the player's own last turn back, which leads home as well.
  const next = way ? way[0] : made.at(-1);
  if (!next) return null;
  return turnOf(way ? next : backOf(next));
}
