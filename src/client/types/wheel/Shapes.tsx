import type { Dir } from "../../../core/iso.ts";
import { WELL } from "../../../core/room.ts";
import {
  type Hall,
  heightsOf,
  type State,
  wheelAt,
} from "../../../core/types/wheel-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { wheelOn } from "../../board/parts/wheel";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";

// The boxes of a Turntable board, for the view and the guide: blocks, the
// turntables, gems, the flag and the walker.

/** Of a tapped item: its turntable and, for an arm, which it was at the start. */
export function partOf(id: string): { n: number; arm: number } | null {
  const [kind, n, arm] = id.split(" ");
  if (!["well", "plate", "hub", "button", "arm"].includes(kind as string))
    return null;
  return { n: Number(n), arm: kind === "arm" ? Number(arm) : -1 };
}

/** The cell of an item now, or -1. */
export function cellOf(hall: Hall, { turns }: State, id: string): number {
  const part = partOf(id);
  if (part) {
    if (id.startsWith("hub")) return hall.wheels[part.n]?.cell ?? -1;
    if (part.arm < 0) return -1;
    const side = (part.arm + (turns[part.n] ?? 0)) % 4;
    return hall.wheels[part.n]?.arms[side] ?? -1;
  }
  const [kind, i] = id.split(" ");
  return kind === "flag" || i === undefined ? -1 : Number(i);
}

/** The item the walker stands on. */
export function under(hall: Hall, { at, turns }: State): string {
  const n = wheelAt(hall, at);
  if (n < 0) return `cell ${at}`;
  const side = hall.wheels[n]?.arms.indexOf(at) ?? -1;
  if (side < 0) return `hub ${n}`;
  return `arm ${n} ${(((side - (turns[n] ?? 0)) % 4) + 4) % 4}`;
}

/** The highest point ever drawn: the walker or the flag on the highest block. */
export const topOf = ({ ground, wheels }: Hall) =>
  Math.max(
    ...[...ground, ...wheels.flatMap((w) => [w.middle, ...w.highs])].filter(
      (z) => z !== WELL,
    ),
  ) + 1.45;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  hall: Hall,
  state: State,
  dir: Dir,
  bump: Bump | null = null,
): IsoItem[] {
  const { w, ground, wheels, flag } = hall;
  const { at, turns, left } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const on = wheelAt(hall, at);
  const [x, y] = spot(wheels[on]?.cell ?? 0, 0);
  return [
    ...ground.flatMap((z, cell) =>
      z === WELL ? [] : [blockOn(`cell ${cell}`, spot(cell, z))],
    ),
    ...wheels.flatMap(({ cell, middle, highs }, n) =>
      wheelOn({
        x: cell % w,
        y: Math.floor(cell / w),
        middle,
        highs,
        quarters: turns[n] ?? 0,
        digit: n + 1,
        idOf: (part, arm) =>
          arm === undefined ? `${part} ${n}` : `${part} ${n} ${arm}`,
      }),
    ),
    ...left.map((cell) => gemOn(`gem ${cell}`, spot(cell, ground[cell] ?? 0))),
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightsOf(hall, turns)[at] ?? 0), { dir, bump }),
      turn:
        on < 0
          ? undefined
          : {
              id: `wheel ${on}`,
              x: x + 0.5,
              y: y + 0.5,
              quarters: turns[on] ?? 0,
            },
    },
  ];
}
