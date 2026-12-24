import type { Dir } from "../../../core/iso.ts";
import {
  type Board,
  heightOf,
  type State,
} from "../../../core/types/climb-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import {
  type Bump,
  blockOn,
  crateOn,
  flagOn,
  walkerOn,
} from "../../board/RoomPieces";

// The boxes of a Step Up board, for the view and the guide.

const groundId = (cell: number) => `cell ${cell}`;
const crateId = (i: number) => `crate ${i}`;

/** The cell of an item, for a tap. */
export function cellOf(state: State, id: string): number {
  const [kind, i] = id.split(" ");
  return (kind === "crate" ? state.crates[Number(i)]?.cell : Number(i)) ?? -1;
}

/** The item the walker stands on. */
export function under(board: Board, state: State): string {
  const z = heightOf(board, state, state.at) - 1;
  const i = state.crates.findIndex((c) => c.cell === state.at && c.z === z);
  return i < 0 ? groundId(state.at) : crateId(i);
}

/** The highest point ever drawn: a walker on a crate on the highest block. */
export const topOf = (board: Board) => Math.max(...board.ground) + 2;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  board: Board,
  state: State,
  dir: Dir,
  bump?: Bump | null,
): IsoItem[] {
  const { w, ground, flag } = board;
  const on = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  return [
    ...ground.map((z, i) => blockOn(groundId(i), on(i, z))),
    ...state.crates.map((c, i) => crateOn(crateId(i), on(c.cell, c.z))),
    ...(flag < 0 ? [] : [flagOn(on(flag, ground[flag] ?? 0))]),
    walkerOn(on(state.at, heightOf(board, state, state.at)), { dir, bump }),
  ];
}
