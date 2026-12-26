import type { Dir } from "../../../core/iso.ts";
import {
  heightOf,
  isDry,
  MAX_WATER,
  type Pool,
  type State,
  turnable,
  valveOf,
} from "../../../core/types/water-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import {
  SUNK_HIGH,
  sunk,
  surfaceOn,
  valveOn,
  valveWheelOn,
  waterOn,
} from "../../board/parts/water";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";

// The boxes of a Water Level board, for the view and the guide: blocks, the
// water on the low ones, valves and gems, the flag and the walker.

const groundId = (cell: number) => `cell ${cell}`;
const waterId = (cell: number) => `water ${cell}`;

/** The cell of an item, for a tap, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "flag" || i === undefined ? -1 : Number(i);
}

/** The item the walker stands or swims on. */
export const under = (pool: Pool, { at, water }: State): string =>
  isDry(pool, at, water) ? groundId(at) : waterId(at);

/** The highest point ever drawn: the walker or the flag on the highest block. */
export const topOf = (pool: Pick<Pool, "ground">) =>
  Math.max(MAX_WATER, ...pool.ground) + 1.45;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  pool: Pool,
  state: State,
  dir: Dir,
  {
    bump,
    turns,
  }: { bump?: Bump | null; turns?: ReadonlyMap<number, number> } = {},
): IsoItem[] {
  const { w, ground, items } = pool;
  const { at, water, left } = state;
  const near = turnable(pool, state) !== null;
  const xy = (cell: number) => [cell % w, Math.floor(cell / w)] as const;

  const thingOn = (cell: number): IsoItem | null => {
    const [x, y] = xy(cell);
    const z = ground[cell] ?? 0;
    const isUp = isDry(pool, cell, water);
    if (cell === pool.flag)
      return flagOn([x, y, z], isUp ? undefined : SUNK_HIGH.flag);
    if (left.includes(cell)) return gemOn(`gem ${cell}`, [x, y, z]);
    const level = valveOf(items[cell]);
    if (level === null) return null;
    return valveOn(`valve ${cell}`, [x, y, z], {
      level,
      isUp,
      isNear: near && cell === state.at,
      turn: 60 * (turns?.get(cell) ?? 0),
    });
  };

  const [x, y] = xy(at);
  return [
    ...ground.flatMap((z, cell) => {
      const [x, y] = xy(cell);
      const floor = blockOn(groundId(cell), [x, y, z]);
      const thing = thingOn(cell);
      const all = !thing
        ? [floor]
        : isDry(pool, cell, water)
          ? [floor, thing]
          : [sunk(floor, thing)];
      // Only where a tap does something: it covers cells behind it.
      const isNear =
        Math.abs(x - (at % w)) + Math.abs(y - Math.floor(at / w)) < 2;
      if (isNear && valveOf(items[cell]) !== null && isDry(pool, cell, water))
        all.push(valveWheelOn(`wheel ${cell}`, [x, y, z]));
      if (z >= MAX_WATER) return all;
      return [
        ...all,
        waterOn(waterId(cell), [x, y, z], {
          top: Math.max(z, water),
          upTo: "surface",
          cell,
        }),
      ];
    }),
    surfaceOn("surface", water),
    {
      ...walkerOn([x, y, heightOf(pool, at, water)], {
        dir,
        bump,
        isAfloat: !isDry(pool, at, water),
      }),
      on: "surface",
    },
  ];
}
