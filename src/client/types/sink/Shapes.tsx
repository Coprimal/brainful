import { BASE, cellBox, type Dir, type Point } from "../../../core/iso.ts";
import type { Ground, State } from "../../../core/types/sink-sim.ts";
import { facesOf, line, xy } from "../../board/faces.ts";
import { type At, type IsoItem, roundness } from "../../board/IsoPicture";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";
import "./shapes.css";

// The boxes of a Soft Ground board, for the view and the guide: firm blocks,
// soft ones like a pile of cushions, the gems, the flag and the walker.

const SOFT = "color-mix(in oklab, var(--board-key-2) 46%, var(--board-cell))";

/** Where the dots sit: as many as the steps a cell can still sink. */
const DOTS: readonly (readonly number[])[] = [
  [],
  [0.5],
  [0.33, 0.67],
  [0.28, 0.5, 0.72],
];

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

/** `at` counts from the top: that is where a floor that sinks is. */
function Cushions({ at, high }: { at: At; high: number }) {
  const [a, b] = [0.13, 0.87];
  const sides = facesOf((x, y, z) => at(x, y, z - high), 1, high).slice(0, 2);
  const seam: Point[] = [at(a, a, 0), at(b, a, 0), at(b, b, 0), at(a, b, 0)];
  return (
    <>
      {sides.map((on, i) =>
        Array.from({ length: high }, (_, step) => {
          const [from, to] = [on(0, step / high), on(1, step / high)];
          const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + 5 };
          return (
            <path
              key={`${i} ${step}`}
              class="sink-fold"
              d={`M${xy(from)}Q${xy(mid)} ${xy(to)}`}
            />
          );
        }),
      )}
      <path
        class={high ? "sink-seam" : "sink-seam is-worn"}
        d={`${line(seam)}Z`}
      />
      {DOTS[high]?.map((u) => {
        const p = at(u, u, 0);
        return (
          <ellipse
            key={u}
            class="sink-dot"
            cx={p.x}
            cy={p.y}
            rx={6.5}
            ry={6.5 * roundness(at)}
          />
        );
      })}
    </>
  );
}

/** A cushion for every step it is high; worn down it is a flat cloth. */
const softOn = (
  id: string,
  [x, y, high]: readonly [number, number, number],
): IsoItem => ({
  id,
  box: cellBox(x, y, -BASE, high),
  grows: true,
  color: SOFT,
  deco: (at) => <Cushions at={at} high={high} />,
});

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
