import type { Dir } from "../../../core/iso.ts";
import type { Ground, State } from "../../../core/types/sink-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { softOn } from "../../board/parts/sink";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";

// The boxes of a Soft Ground board, for the view and the guide: firm blocks,
// soft ones like a pile of cushions, the gems, the flag and the walker.

const groundId = (cell: number) => `cell ${cell}`;

/** The cell of an item, for a tap, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "flag" || i === undefined ? -1 : Number(i);
}

/** The item the walker stands on. */
export const under = ({ at }: State): string => groundId(at);

/** The highest point ever drawn: the walker or the flag on the highest block. */
export const topOf = ({ ground }: Pick<Ground, "ground">) =>
  Math.max(...ground) + 1.45;

/** Everything on the board; one of a guide may do without a walker or a flag (-1). */
export function itemsOf(
  { w, flag, soft }: Pick<Ground, "w" | "flag" | "soft">,
  { at, high, left }: State,
  dir: Dir,
  bump?: Bump | null,
): IsoItem[] {
  const spot = (cell: number) =>
    [cell % w, Math.floor(cell / w), high[cell] ?? 0] as const;
  return [
    ...high.map((_, cell) =>
      (soft.includes(cell) ? softOn : blockOn)(groundId(cell), spot(cell)),
    ),
    ...left.map((cell) => gemOn(`gem ${cell}`, spot(cell))),
    ...(flag < 0 ? [] : [flagOn(spot(flag))]),
    ...(at < 0 ? [] : [walkerOn(spot(at), { dir, bump: bump ?? null })]),
  ];
}
