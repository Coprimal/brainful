import { shortestWay } from "../shortest.ts";
import type { VerifyResult } from "./common.ts";

// The rules of the hanoi type (Tower of Hanoi) without zod, for `hanoi.ts`
// (after its schema parse) and the client's view, whose lazy chunk must not
// carry zod: the level guard, the moves, the shortest way and the check.
//
// An arrangement is one digit per disc, from the smallest to the largest: the
// peg it stands on, 0 to 2. Any such text is legal, since on a peg the larger
// disc always lies below. The start and the goal may be any two of them.

export const PEGS = 3;
export const MIN_DISCS = 3;
export const MAX_DISCS = 6;
export const MAX_MOVES = 500;
/** Easy: at most this many moves. */
export const EASY_MOVES = 5;

/** A level's `data` once it has passed `hanoi.ts`'s schema. */
export type HanoiData = { start: string; goal: string };

/** The peg of each disc, from the smallest to the largest. */
export type State = string;
/** From a peg to a peg. */
export type Move = readonly [number, number];

const isState = (s: unknown): s is State =>
  typeof s === "string" &&
  s.length >= MIN_DISCS &&
  s.length <= MAX_DISCS &&
  /^[012]*$/.test(s);

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { start, goal } = data as Record<string, unknown>;
  if (!isState(start) || !isState(goal)) return "bad-pegs";
  if (start.length !== goal.length) return "other-discs";
  return start === goal ? "solved" : null;
}

/** The disc on top of a peg, or -1: discs count from the smallest, 0. */
export const topOf = (s: State, peg: number): number => s.indexOf(String(peg));

/** Whether the top disc of one peg may go on the other. */
export function canMove(s: State, [from, to]: Move): boolean {
  const disc = topOf(s, from);
  const under = topOf(s, to);
  return from !== to && disc >= 0 && (under < 0 || disc < under);
}

const ALL: readonly Move[] = Array.from({ length: PEGS * PEGS }, (_, i) => [
  Math.floor(i / PEGS),
  i % PEGS,
]);

/** The moves that can be made now. */
export const waysOn = (s: State): Move[] => ALL.filter((m) => canMove(s, m));

export function after(s: State, [from, to]: Move): State {
  const disc = topOf(s, from);
  return s.slice(0, disc) + to + s.slice(disc + 1);
}

/** The fewest moves from `s` to `goal`; there always is a way. At most 729
 * arrangements. */
export const shortest = (s: State, goal: State): Move[] =>
  shortestWay(s, goal, waysOn, after) ?? [];

/** Whether the moves bring the discs to the goal. The first fault wins. */
export function check(d: HanoiData, moves: readonly Move[]): VerifyResult {
  let s = d.start;
  for (const m of moves) {
    if (!canMove(s, m)) return { ok: false, reason: "not-a-move" };
    s = after(s, m);
  }
  return s === d.goal ? { ok: true } : { ok: false, reason: "not-the-goal" };
}
