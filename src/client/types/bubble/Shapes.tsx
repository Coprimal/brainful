import { cellBox, UNIT } from "../../../core/iso.ts";
import { BOX_INSET, topOf as heightOf } from "../../../core/room.ts";
import {
  crateUnder,
  type Loft,
  type State,
} from "../../../core/types/bubble-sim.ts";
import { line, xy } from "../../board/faces.ts";
import type { At, IsoItem } from "../../board/IsoPicture";
import type { Bump as Refused } from "../../board/RoomBoard";
import {
  blockOn,
  crateOn,
  flagOn,
  Planks,
  walkerOn,
} from "../../board/RoomPieces";
import { blowable, crateOfLetter, facingOf, heldBy } from "./logic.ts";
import "./shapes.css";

// The boxes of a Bubbles board, for the view and the guide: the floor, the
// crates, the bubble round one of them with its shade below, the small bubbles
// over the crates beside the walker, the flag and the walker.

const WIDE = 1 - 2 * BOX_INSET;
/** The bubble goes clear round a crate. */
const ROUND = 0.75 * UNIT;
/** How high a small bubble hangs over its crate, and its half width there. */
const HANG = 0.3;
const SMALL = 0.22;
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

/** A bubble round 0,0 with its light, `r` units wide each way. */
const Bubble = ({ r }: { r: number }) => (
  <>
    <circle class="bubble-skin" r={r} />
    <g transform={`scale(${(r / 45).toFixed(3)})`}>
      <path class="bubble-gleam" d="M-35 -13A37 37 0 0 1 -13 -35" />
      <path class="bubble-gleam" d="M-5 -37.5A37 37 0 0 1 0 -38" />
      <path class="bubble-gleam is-low" d="M36 12A38 38 0 0 1 17 34" />
    </g>
  </>
);

/** The small bubble that a tap blows, or bursts. */
const Small = ({ at, isUp }: { at: At; isUp: boolean }) => (
  <g transform={`translate(${xy(at(SMALL, SMALL, SMALL))})`}>
    {isUp ? (
      <>
        <circle class="bubble-dot is-up" r={13} />
        <path
          class="bubble-burst"
          d="M0 -4V-9M0 4V9M-4 0H-9M4 0H9M-3 -3L-6.200 -6.200M3 3L6.200 6.200M-3 3L-6.200 6.200M3 -3L6.200 -6.200"
        />
      </>
    ) : (
      <>
        <circle class="bubble-dot" r={12} />
        <path
          class="bubble-dot__gleam"
          d="M-8 -2.500A8.400 8.400 0 0 1 -2.500 -8"
        />
      </>
    )}
  </g>
);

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

  const boxes = crates.map(({ cell, z }, n): IsoItem => {
    const item = crateOn(`crate ${n}`, spot(cell, z));
    return {
      ...item,
      nudge:
        bump && n === held ? { x: 0, y: 0, z: LEAN, n: bump.n } : undefined,
      deco: (p) => {
        const mid = p(WIDE / 2, WIDE / 2, 1);
        return (
          <>
            <Planks at={p} />
            {n === up && (
              <g transform={`translate(${xy(p(WIDE / 2, WIDE / 2, 0.5))})`}>
                <g class="bubble-ball">
                  <Bubble r={ROUND} />
                </g>
              </g>
            )}
            {/* On the front edge, clear of the small bubble. */}
            <g class="bubble-key">
              <circle cx={mid.x} cy={mid.y + 11} r={9} />
              <text x={mid.x} y={mid.y + 15}>
                {n + 1}
              </text>
            </g>
          </>
        );
      },
    };
  });

  // Where the crate in the air would land: nobody walks there meanwhile.
  const lifted = crates[up];
  const shades: IsoItem[] = [];
  if (lifted) {
    const others = crates.filter((_, n) => n !== up);
    const z = heightOf(loft, others, lifted.cell);
    const [x, y] = spot(lifted.cell, z);
    if (z < lifted.z)
      shades.push({
        id: "shade",
        box: cellBox(x, y, z, z, BOX_INSET),
        room: BOX_INSET,
        ghost: true,
        deco: (p) => (
          <path
            class="bubble-shade"
            d={`${line([p(0, 0, 0), p(WIDE, 0, 0), p(WIDE, WIDE, 0), p(0, WIDE, 0)])}Z`}
          />
        ),
      });
  }

  const small = blowable(loft, state).flatMap((n): IsoItem[] => {
    const crate = crates[n];
    if (!crate) return [];
    const [x, y, z] = spot(crate.cell, crate.z + 1 + HANG);
    return [
      {
        id: `blow ${n}`,
        box: cellBox(x, y, z, z + 2 * SMALL, 0.5 - SMALL),
        deco: (p) => <Small at={p} isUp={n === up} />,
      },
    ];
  });

  const on = crateUnder(loft, crates, at);
  const isStep = bump !== null && asked < 0;
  const look = facingOf(isStep ? bump.letter : moves);
  return [
    ...ground.map((z, cell) => blockOn(`cell ${cell}`, spot(cell, z))),
    ...shades,
    ...boxes,
    ...small,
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
