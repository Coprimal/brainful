import {
  crateUnder,
  floorOf,
  type Hall,
  heightIn,
  isPressed,
  type State,
} from "../../../core/types/lift-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { heldSigns, liftOn, plateOn } from "../../board/parts/lift";
import {
  type Bump,
  blockOn,
  crateOn,
  flagOn,
  Planks,
  PushArrow,
  walkerOn,
} from "../../board/RoomPieces";
import { facingOf, movedOf, pushOf } from "./logic.ts";

// The boxes of a Lifts board, for the view and the guide: the floor, the plates
// with their buttons, the lifts on their posts, crates, the flag, the walker.

/** The cell of an item, for a tap, or -1. */
export function cellOf({ crates }: State, id: string): number {
  const [kind, i] = id.split(" ");
  if (i === undefined) return -1;
  return kind === "crate" ? (crates[Number(i)]?.cell ?? -1) : Number(i);
}

/** The item the walker stands on. */
export function under(hall: Hall, state: State): string {
  const { at, crates } = state;
  const n = crateUnder(floorOf(hall, state), crates, at);
  if (n >= 0) return `crate ${n}`;
  if (hall.pairs.some(({ lifts }) => lifts.includes(at))) return `lift ${at}`;
  return hall.pairs.some(({ plate }) => plate === at)
    ? `plate ${at}`
    : `cell ${at}`;
}

/** The highest point ever drawn: somebody on a crate on the highest floor. */
export const topOf = ({ ground, pairs, up }: Hall) =>
  Math.max(
    2,
    ...ground,
    ...pairs.flatMap(({ lifts }) => lifts.map((c) => (ground[c] ?? 0) + up)),
  ) + 2;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  hall: Hall,
  state: State,
  moves: string,
  {
    bump = null,
    before = null,
  }: { bump?: Bump | null; before?: State | null } = {},
): IsoItem[] {
  const { w, ground, flag, pairs } = hall;
  const { at, crates } = state;
  const floor = floorOf(hall, state);
  const moved = movedOf(hall, state, before);
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;

  const floors = ground.flatMap((z, cell): IsoItem[] => {
    const idOf = (part: string) => `${part} ${cell}`;
    const plate = pairs.findIndex((p) => p.plate === cell);
    const lift = pairs.findIndex((p) => p.lifts.includes(cell));
    if (plate >= 0)
      return plateOn(spot(cell, z), {
        pair: plate,
        isDown: isPressed(pairs[plate] ?? { plate: -1, lifts: [] }, state),
        idOf,
      });
    if (lift < 0) return [blockOn(`cell ${cell}`, spot(cell, z))];
    return liftOn(spot(cell, z), {
      pair: lift,
      top: floor[cell] ?? z,
      late: moved[cell] || undefined,
      idOf,
    });
  });

  const boxes = crates.map(({ cell, z }, n): IsoItem => {
    const push = pushOf(hall, state, n);
    const held = pairs.findIndex((p) => p.plate === cell);
    return {
      ...crateOn(`crate ${n}`, spot(cell, z)),
      late: moved[cell] || undefined,
      deco: (p) => (
        <>
          <Planks at={p} />
          {held >= 0 && z === ground[cell] && heldSigns(p, held)}
          {push && <PushArrow at={p} dir={push} />}
        </>
      ),
    };
  });

  return [
    ...floors,
    ...boxes,
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    ...(at < 0
      ? []
      : [
          {
            ...walkerOn(spot(at, heightIn(hall, state, at)), {
              dir: bump?.dir ?? facingOf(moves),
              bump,
            }),
            late: moved[at] || undefined,
          },
        ]),
  ];
}
