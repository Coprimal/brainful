import { topOf as heightOf } from "../../../core/room.ts";
import {
  crateUnder,
  type Loft,
  type State,
} from "../../../core/types/bubble-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { bubbleRound, bubbleShadeOn, Signs } from "../../board/parts/bubble";
import type { Bump as Refused } from "../../board/RoomBoard";
import {
  blockOn,
  crateOn,
  flagOn,
  Planks,
  PushArrow,
  sidesOf,
  walkerOn,
} from "../../board/RoomPieces";
import {
  besideOf,
  crateOfLetter,
  facingOf,
  heldBy,
  liftable,
  pushOf,
} from "./logic.ts";

// The boxes of a Bubbles board, for the view and the guide: the floor, the
// crates with a sign on those that a bubble can lift, the bubble round one of
// them with its shade below, the flag and the walker.

/** How far a crate that is held down leans up, in steps. */
const LEAN = 0.12;

/** The cell of an item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" ? Number(i) : -1;
}

/** The item the walker stands on. */
export function under(loft: Loft, { at, crates }: State): string {
  const n = crateUnder(loft, crates, at);
  return n < 0 ? `cell ${at}` : `crate ${n}`;
}

/** The highest point ever drawn: a crate may go over the highest floor. */
export const topOf = ({ ground }: Loft) => Math.max(2, ...ground) + 2;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  loft: Loft,
  state: State,
  moves: string,
  bump: Refused | null = null,
): IsoItem[] {
  const { w, ground, flag } = loft;
  const { at, crates, up } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const asked = crateOfLetter(bump?.letter ?? "");
  const held = asked < 0 ? -1 : heldBy(loft, state, asked);

  const on = crateUnder(loft, crates, at);
  const canLift = liftable(loft, state);
  const besides = besideOf(loft, state);

  const boxes = crates.map(({ cell, z }, n): IsoItem => {
    const item = crateOn(`crate ${n}`, spot(cell, z));
    const push = pushOf(loft, state, n);
    return {
      ...item,
      nudge:
        bump && n === held ? { x: 0, y: 0, z: LEAN, n: bump.n } : undefined,
      deco: (p) => (
        <>
          <Planks at={p} />
          {push && <PushArrow at={p} dir={push} />}
          {canLift.includes(n) && (
            <Signs
              at={p}
              digit={n + 1}
              isUp={n === up}
              hasTop={n !== on && !besides.includes(n)}
            />
          )}
          {n === up && bubbleRound(p)}
        </>
      ),
    };
  });

  // Where the crate in the air would land: nobody walks there meanwhile.
  const lifted = crates[up];
  const shades: IsoItem[] = [];
  if (lifted) {
    const others = crates.filter((_, n) => n !== up);
    const z = heightOf(loft, others, lifted.cell);
    if (z < lifted.z) shades.push(bubbleShadeOn("shade", spot(lifted.cell, z)));
  }

  // Beside the walker a tap on the top is a step, and one on a side is not.
  const sides = besides.flatMap((n) => {
    const crate = crates[n];
    return crate ? sidesOf(`side ${n}`, spot(crate.cell, crate.z)) : [];
  });

  const isStep = bump !== null && asked < 0;
  const look = facingOf(isStep ? bump.letter : moves);
  return [
    ...ground.map((z, cell) => blockOn(`cell ${cell}`, spot(cell, z))),
    ...shades,
    ...boxes,
    ...sides,
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightOf(loft, crates, at)), {
        dir: look,
        bump: isStep ? { dir: look, n: bump.n } : null,
      }),
      on: on < 0 ? undefined : `crate ${on}`,
    },
  ];
}
