import { BASE, type Dir } from "../../../core/iso.ts";
import { topOf as heightOf } from "../../../core/room.ts";
import {
  blocksOf,
  blockUnder,
  inWay,
  type State,
  type Yard,
} from "../../../core/types/rails-sim.ts";
import { facesOf } from "../../board/faces.ts";
import type { IsoItem } from "../../board/IsoPicture";
import {
  Flash,
  railBlockOn,
  railOn,
  railShadeOn,
  targetsOf,
} from "../../board/parts/rails";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";
import { blockOfLetter, letterOn, wayOf } from "./logic.ts";

// The boxes of an On Rails board, for the view and the guide: the floor, the
// rails, their blocks, gems, the flag and the walker.

/** How far a block that can't start leans, in cells or steps. */
const LEAN = 0.16;

/** The cell of an item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" || kind === "gem" ? Number(i) : -1;
}

/** The item the walker stands on. */
export function under(yard: Yard, { at, gone }: State): string {
  const n = blockUnder(yard, blocksOf(yard, gone), at);
  return n < 0 ? `cell ${at}` : `block ${n}`;
}

/** The highest point ever drawn: the walker or the flag on the highest top. */
export const topOf = ({ ground, rails }: Yard) =>
  Math.max(...ground, ...rails.flatMap((r) => r.stops.map((s) => s.z + 1))) +
  1.45;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  yard: Yard,
  state: State,
  dir: Dir,
  bump: { letter: string; n: number } | null = null,
): IsoItem[] {
  const { w, ground, rails, flag } = yard;
  const { at, gone, left } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const blocks = blocksOf(yard, gone);
  const on = blockUnder(yard, blocks, at);

  // A block that can't start leans its way, and what is in the way flashes.
  const stuck = bump ? blockOfLetter(bump.letter) : -1;
  const way = stuck < 0 ? null : wayOf(yard, stuck, gone[stuck] === true);
  const stop = stuck < 0 ? null : inWay(yard, state, stuck);
  const nudge = bump &&
    way && {
      x: LEAN * Math.sign(way.x),
      y: LEAN * Math.sign(way.y),
      z: LEAN * Math.sign(way.z),
      n: bump.n,
    };
  const isHit = (id: string) =>
    stop?.isWalker === true && id === under(yard, state);

  const floors = ground.map((z, cell): IsoItem => {
    const item = blockOn(`cell ${cell}`, spot(cell, z));
    if (!isHit(item.id)) return item;
    return {
      ...item,
      deco: (at) => (
        <Flash faces={facesOf(at, 1, BASE + z).slice(2)} n={bump?.n ?? 0} />
      ),
    };
  });

  const cubes = blocks.map(({ cell, z }, n): IsoItem => {
    const id = `block ${n}`;
    return railBlockOn(id, spot(cell, z), {
      next: wayOf(yard, n, gone[n] === true),
      isGone: gone[n] === true,
      digit: n + 1,
      flash: stop?.blocks.includes(n) || isHit(id) ? (bump?.n ?? 0) : null,
      nudge: (n === stuck && nudge) || undefined,
    });
  });

  const shades = blocks.map(({ cell }, n): IsoItem => {
    const z = ground[cell] ?? 0;
    const { x, y } = wayOf(yard, n, gone[n] === true);
    const from = ground[cell + x + y * w] ?? z;
    return railShadeOn(`shade ${n}`, spot(cell, z), { x, y, z: from - z });
  });

  /**
   * A tap on a block beside the walker is a step onto it, so the rail takes the
   * tap that sends it, once nothing is in its way.
   */
  const isSent = rails.map((_, n) => {
    if (letterOn(yard, state, `block ${n}`) === String(n + 1)) return false;
    const { blocks: inIt, isWalker } = inWay(yard, state, n);
    return inIt.length === 0 && !isWalker;
  });
  const sends = rails.flatMap((rail, n): IsoItem[] =>
    isSent[n]
      ? targetsOf(w, rail, gone[n] === true).map((box) => ({
          id: `send ${n}`,
          box,
        }))
      : [],
  );

  const lean: Bump | null =
    bump && stuck < 0 ? { dir: bump.letter as Dir, n: bump.n } : null;
  return [
    ...floors,
    ...shades,
    ...rails.flatMap((rail, n) =>
      railOn(`rail ${n}`, yard, rail, isSent[n] === true),
    ),
    ...cubes,
    ...sends,
    ...left.map((cell) => gemOn(`gem ${cell}`, spot(cell, ground[cell] ?? 0))),
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightOf(yard, blocks, at)), {
        dir: lean?.dir ?? dir,
        bump: lean,
      }),
      // A rider comes from where its block does.
      via: on < 0 ? undefined : [wayOf(yard, on, gone[on] === true)],
      nudge: (on === stuck && nudge) || undefined,
    },
  ];
}
