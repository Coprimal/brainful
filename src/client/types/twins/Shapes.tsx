import {
  type Dir,
  MAX_WALKERS,
  type Stage,
  type State,
} from "../../../core/types/twins-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { blockOn, flagOn, walkerOn } from "../../board/RoomPieces";

// The boxes of a Twins board, for the view and the guide.

const groundId = (cell: number) => `cell ${cell}`;

/** The cell of a tapped item, or -1; the walkers and flags take no taps. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" ? Number(i) : -1;
}

/** The cells the walkers stand on, also those on a head. */
export const under = ({ walkers }: State): string[] => [
  ...new Set(walkers.map((o) => groundId(o.cell))),
];

/** The highest point ever drawn: all walkers on the highest block. */
export const topOf = (stage: Stage) => Math.max(...stage.ground) + MAX_WALKERS;

/** `lean`: who can't go that way leans, once for each `n`. */
export type Lean = { who: readonly boolean[]; n: number };

/** Everything on the board. */
export function itemsOf(
  stage: Stage,
  { walkers }: State,
  dir: Dir,
  lean: Lean | null = null,
): IsoItem[] {
  const { w, ground, flags } = stage;
  const on = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  return [
    ...ground.map((z, cell) => blockOn(groundId(cell), on(cell, z))),
    ...flags.map((cell) => ({
      ...flagOn(on(cell, ground[cell] ?? 0)),
      id: `flag ${cell}`,
    })),
    ...walkers.map(({ cell, z }, i) => ({
      ...walkerOn(on(cell, z), {
        dir,
        bump: lean?.who[i] ? { dir, n: lean.n } : null,
      }),
      id: `walker ${i}`,
    })),
  ];
}
