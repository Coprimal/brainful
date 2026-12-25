import { canWalk, DIRS, topOf } from "../../../core/room.ts";
import {
  blockUnder,
  FORCE,
  type Hall,
  reachOf,
  type State,
} from "../../../core/types/magnet-sim.ts";
import type { Spot } from "../../board/isoTurn";
import { adjacentDir, type Dir } from "../../board/steps.ts";

// The pure part of the Magnet board. No DOM, no i18n.

/** The way a letter points the magnet, or null for a step. */
export const forceOf = (letter: string): Dir | null =>
  DIRS.find((dir) => FORCE[dir] === letter) ?? null;

/** The "move" of a tap on block n behind another one: always refused. */
export const hiddenOf = (letter: string): number =>
  letter.startsWith("!") ? Number(letter.slice(1)) : -1;

/** The way from one cell to another in its row or column, or null. */
export function dirTo(w: number, from: number, to: number): Dir | null {
  const dx = (to % w) - (from % w);
  const dy = Math.floor(to / w) - Math.floor(from / w);
  if ((dx === 0) === (dy === 0)) return null;
  if (dx !== 0) return dx < 0 ? "L" : "R";
  return dy < 0 ? "U" : "D";
}

/** The move of the arrows over a cell; one beside the walker is a step. */
function letterOver(hall: Hall, state: State, cell: number) {
  if (adjacentDir(hall.w, hall.h, state.at, cell)) return undefined;
  const dir = DIRS.find((d) => reachOf(hall, state, d).lane.includes(cell));
  return dir && FORCE[dir];
}

/**
 * The move of a tapped item: the magnet on a block, but one beside the walker
 * is a cell to step to, like any other, unless it is too high to climb. The
 * arrows of a block ("fly d 0") send it, also from beside it, and so do the
 * cells below them: on a phone an arrow alone is too small for a finger.
 * null: it is not in line; see `hiddenOf` for one behind a nearer block.
 */
export function letterOn(
  hall: Hall,
  state: State,
  id: string,
): string | null | undefined {
  const [kind, i] = id.split(" ");
  if (kind === "fly") return i;
  if (kind === "cell") return letterOver(hall, state, Number(i));
  if (kind !== "block") return undefined;
  const n = Number(i);
  const { at, blocks } = state;
  const cell = blocks[n]?.cell ?? -1;
  const step = adjacentDir(hall.w, hall.h, at, cell);
  const high = topOf(hall, blocks, cell);
  if (step && blockUnder(hall, blocks, cell) === n)
    if (canWalk(topOf(hall, blocks, at), high)) return step;
  const dir = step ?? dirTo(hall.w, at, cell);
  if (!dir) return null;
  const hit = reachOf(hall, state, dir).n;
  if (hit === n || hit < 0) return FORCE[dir];
  return letterOver(hall, state, cell) ?? `!${n}`;
}

/** The way the walker looks: that of its last move. */
export const facingOf = (moves: string): Dir =>
  (moves.slice(-1).toUpperCase() || "D") as Dir;

/** The block that flew last, and its way: level first, then down. */
export function flightOf(
  { w }: Pick<Hall, "w">,
  { blocks }: State,
  before: State | null,
): { n: number; via: Spot[] } | null {
  const n = blocks.findIndex((b, i) => b.cell !== before?.blocks[i]?.cell);
  const [to, from] = [blocks[n], before?.blocks[n]];
  if (!to || !from) return null;
  const z = from.z - to.z;
  const start = {
    x: (from.cell % w) - (to.cell % w),
    y: Math.floor(from.cell / w) - Math.floor(to.cell / w),
    z,
  };
  return { n, via: z > 0 ? [start, { x: 0, y: 0, z }] : [start] };
}
