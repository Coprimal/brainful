import type { View } from "../../../core/iso.ts";
import { topOf as heightOf } from "../../../core/room.ts";
import {
  crateUnder,
  type State,
  type Yard,
} from "../../../core/types/rewind-sim.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { BackArrows, copyOn, Key } from "../../board/parts/rewind";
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
  type Back,
  besideOf,
  crateOfLetter,
  facingOf,
  pushOf,
  stayOf,
  viaOf,
} from "./logic.ts";

// The boxes of a Rewind board, for the view and the guide: the floor, the
// crates, a faint copy of each at the place its last push took it from, with an
// arrow that leads there, the flag and the walker.

/** How far a crate that has to stay leans to its old place, in cells. */
const LEAN = 0.1;

/** The cell of an item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" ? Number(i) : -1;
}

/** The item the walker stands on. */
export function under(yard: Yard, { at, crates }: State): string {
  const n = crateUnder(yard, crates, at);
  return n < 0 ? `cell ${at}` : `crate ${n}`;
}

/** The highest point ever drawn: somebody on a crate on the highest floor. */
export const topOf = ({ ground }: Yard) => Math.max(2, ...ground) + 2;

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  yard: Yard,
  state: State,
  moves: string,
  { bump = null, back }: { bump?: Refused | null; back?: Back | null } = {},
): IsoItem[] {
  const { w, ground, flag } = yard;
  const { at, crates } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const asked = crateOfLetter(bump?.letter ?? "");
  const on = crateUnder(yard, crates, at);
  const home = back && crates[back.n];
  const via = home ? viaOf(w, back, home) : undefined;

  const boxes = crates.map(({ cell, z, was }, n): IsoItem => {
    const push = pushOf(yard, state, n);
    const lean = (was ?? { cell }).cell;
    return {
      ...crateOn(`crate ${n}`, spot(cell, z)),
      via: back?.n === n ? via : undefined,
      nudge:
        bump && n === asked
          ? {
              x: LEAN * ((lean % w) - (cell % w)),
              y: LEAN * (Math.floor(lean / w) - Math.floor(cell / w)),
              z: 0,
              n: bump.n,
            }
          : undefined,
      deco: (p) => (
        <>
          <Planks at={p} />
          {push && <PushArrow at={p} dir={push} />}
          {was && <Key at={p} digit={n + 1} />}
        </>
      ),
    };
  });

  const copies = crates.flatMap(({ was }, n): IsoItem[] => {
    if (!was) return [];
    const isIn = at === was.cell || crates.some((c) => c.cell === was.cell);
    return [
      // A new push is a new copy.
      copyOn(`copy ${n} ${was.cell}`, spot(was.cell, was.z), {
        isIn,
        isFree: !stayOf(yard, state, n),
      }),
    ];
  });

  // Beside the walker a tap on the top is a step, one on a side sends back.
  const sides = crates.flatMap((crate, n) => {
    if (!crate.was || stayOf(yard, state, n)) return [];
    return (["crate", "copy"] as const).flatMap((kind) => {
      const place = kind === "crate" ? crate : crate.was;
      return place && besideOf(yard, state, kind, n)
        ? sidesOf(`side ${n} ${kind}`, spot(place.cell, place.z))
        : [];
    });
  });

  const isStep = bump !== null && asked < 0;
  const look = facingOf(isStep ? bump.letter : moves);
  return [
    ...ground.map((z, cell) => blockOn(`cell ${cell}`, spot(cell, z))),
    ...copies,
    ...boxes,
    ...sides,
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightOf(yard, crates, at)), {
        dir: look,
        bump: isStep ? { dir: look, n: bump.n } : null,
      }),
      via: back && on === back.n ? via : undefined,
    },
  ];
}

/** The arrows from the crates to their old places, pale while one has to stay. */
export function WaysBack(props: { yard: Yard; state: State; view: View }) {
  const { yard, state, view } = props;
  const backs = state.crates.flatMap(({ cell, z, was }, n) =>
    was
      ? [
          {
            key: `${n} ${cell} ${was.cell}`,
            from: { cell, z },
            to: was,
            isOff: stayOf(yard, state, n) !== null,
          },
        ]
      : [],
  );
  return <BackArrows w={yard.w} backs={backs} view={view} />;
}
