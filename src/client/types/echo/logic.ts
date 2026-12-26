import {
  cellAt,
  isWon,
  MAX_TICKS,
  type Place,
  type Play,
  replay,
  tickOf,
} from "../../../core/types/echo-sim.ts";
import { solve } from "../../../core/types/echo-solve.ts";
import { adjacentDir, type Dir } from "../../board/steps.ts";

// The pure part of the Past Self board. The move string is the one source of
// truth: the play is its replay by the core, undo pops a letter and the
// submission is the string itself. No DOM, no i18n.

/** The play after `moves`. */
export const playOf = (place: Place, moves: string): Play =>
  replay(place, moves).play;

/** Which self a play is at, counted from 1. */
export const selfOf = (moves: string): number => moves.split("B").length;

/** A review's moves, only when they win; else none. */
export function reviewMoves(place: Place, submission: unknown): string {
  if (typeof submission !== "object" || submission === null) return "";
  const { moves } = submission as { moves?: unknown };
  // The core takes any letter it does not know for a wait.
  if (typeof moves !== "string" || !/^[UDLRWB]*$/.test(moves)) return "";
  const { play, isLegal } = replay(place, moves);
  return isLegal && isWon(place, play) ? moves : "";
}

/** The step of a tap on `cell`: only onto one beside the current self. */
export const letterOfTap = (
  { w, h }: Pick<Place, "w" | "h">,
  { walk }: Play,
  cell: number,
): Dir | null => adjacentDir(w, h, cellAt(walk, walk.length), cell);

/** The way the current self looks: where it last went, a wait does not turn it. */
export const facingOf = (moves: string): Dir =>
  ((moves.split("B").at(-1) ?? "").replaceAll("W", "").at(-1) ?? "D") as Dir;

// ---- where the selves stand ---------------------------------------------

/** The middle of a figure in cell units, and its size against one alone. */
export type Spot = { x: number; y: number; scale: number };

/** One, two or three on a cell, the first self first; none hides another. */
const APART: readonly (readonly Spot[])[] = [
  [{ x: 0.5, y: 0.5, scale: 1 }],
  [
    { x: 0.3, y: 0.31, scale: 0.72 },
    { x: 0.68, y: 0.67, scale: 0.72 },
  ],
  [
    { x: 0.28, y: 0.29, scale: 0.66 },
    { x: 0.72, y: 0.29, scale: 0.66 },
    { x: 0.5, y: 0.7, scale: 0.66 },
  ],
];

/** The same on a plate or a door: its letter keeps the corner at the top left. */
const BY_LETTER: readonly (readonly Spot[])[] = [
  [{ x: 0.56, y: 0.57, scale: 0.92 }],
  [
    { x: 0.7, y: 0.3, scale: 0.72 },
    { x: 0.4, y: 0.7, scale: 0.72 },
  ],
  [
    { x: 0.7, y: 0.28, scale: 0.66 },
    { x: 0.27, y: 0.71, scale: 0.66 },
    { x: 0.72, y: 0.73, scale: 0.66 },
  ],
];

const hasLetter = (char: string | undefined) => /[a-c]/i.test(char ?? "");

/** Where the self of each of `cells` is drawn, in board units. */
export function spotsOf(
  { w, cells: map }: Pick<Place, "w" | "cells">,
  cells: readonly number[],
): Spot[] {
  return cells.map((cell, i) => {
    const mates = cells.filter((c) => c === cell).length;
    const before = cells.slice(0, i).filter((c) => c === cell).length;
    const sets = hasLetter(map[cell]) ? BY_LETTER : APART;
    const spot = (sets[mates - 1] as readonly Spot[])[before] as Spot;
    return {
      x: (cell % w) + spot.x,
      y: Math.floor(cell / w) + spot.y,
      scale: spot.scale,
    };
  });
}

// ---- the strips ---------------------------------------------------------

/** From the tick at which a self came onto a plate to the last one there;
 * `to` is null where it stands there for ever. */
export type Stand = { plate: string; from: number; to: number | null };

/** The walk of one self along the clock; `end` is its last tick. */
export type Strip = { end: number; stands: Stand[] };

/** A strip for each self so far, the first self first. */
export function stripsOf({ cells }: Pick<Place, "cells">, play: Play): Strip[] {
  return [...play.past, play.walk].map((walk, self) => {
    const end = walk.length - 1;
    const stands: Stand[] = [];
    walk.forEach((cell, t) => {
      const plate = cells[cell] as string;
      if (!/[a-c]/.test(plate)) return;
      const last = stands.at(-1);
      if (last?.to === t - 1 && last.plate === plate) last.to = t;
      else stands.push({ plate, from: t, to: t });
    });
    const last = stands.at(-1);
    if (last?.to === end && self < play.past.length) last.to = null;
    return { end, stands };
  });
}

const SPANS = [24, 36, 48, 72, MAX_TICKS];

/** How many ticks the strips show: it grows by leaps, not at each tick. */
export function spanOf({ past, walk }: Play): number {
  const most = Math.max(...[...past, walk].map((w) => w.length - 1));
  return SPANS.find((n) => n >= most) ?? MAX_TICKS;
}

// ---- hints --------------------------------------------------------------

/**
 * The play after a hint, and why it is that one. `on`: it went on. Else it went
 * back to just before the play was lost: `back` within the current walk, `way`
 * into the walk of an earlier self, `more` to the end of that walk, as going
 * back to the start of time was what came too early.
 */
export type Hint = { kind: "on" | "back" | "way" | "more"; moves: string };

/** The hints of one level, and where a play is lost. */
export function createHints(place: Place) {
  /** The winning play found last; every part of it can be won. */
  let way: string | null = null;
  /** The lost play found last; every longer one is lost too. */
  let lost: string | null = null;

  /** What is left to win, null when nothing does. */
  const ask = (moves: string): string | null => {
    if (way?.startsWith(moves)) return way.slice(moves.length);
    if (lost !== null && moves.startsWith(lost)) return null;
    const left = solve(place, playOf(place, moves));
    if (left !== null) way = moves + left;
    return left;
  };

  /** The part of a play after which nothing wins any more, or null. */
  const lostFrom = (moves: string): string | null => {
    if (ask(moves) !== null) return null;
    if (lost !== null && moves.startsWith(lost)) return lost;
    // Once lost a play stays lost, so the first such move is found by halving.
    let won = 0;
    while (won < moves.length && way?.[won] === moves[won]) won++;
    let end = moves.length;
    while (end - won > 1) {
      const mid = (won + end) >> 1;
      if (ask(moves.slice(0, mid)) === null) end = mid;
      else won = mid;
    }
    lost = moves.slice(0, end);
    return lost;
  };

  const next = (moves: string): Hint => {
    const from = lostFrom(moves);
    if (from !== null) {
      const back = from.slice(0, -1);
      if (from.endsWith("B")) return { kind: "more", moves: back };
      const isEarlier = selfOf(back) < selfOf(moves);
      return { kind: isEarlier ? "way" : "back", moves: back };
    }
    let on = moves;
    for (const letter of ask(moves) ?? "") {
      on += letter;
      if (letter === "B") break;
      const play = playOf(place, on);
      const at = place.cells[cellAt(play.walk, tickOf(play))] as string;
      if (letter !== "W" && /[a-c]/.test(at)) break;
    }
    return { kind: "on", moves: on };
  };

  return {
    /** Finds the solution; called ahead of the first press. */
    prepare: () => void ask(""),
    next,
    lostFrom,
  };
}
