import { cellBox } from "../../../core/iso.ts";
import { BOX_INSET } from "../../../core/room.ts";
import { facesOf, line, type OnFace } from "../faces.ts";
import { type At, type IsoItem, ink } from "../IsoPicture";
import { DELTA, type Dir } from "../steps.ts";
import "./magnet.css";

// The magnet the walker carries, metal blocks of both kinds, the arrows of the
// ways they can fly and how far the magnet reached for nothing, drawn once for
// every type that has them.

type Spot = readonly [x: number, y: number, z: number];

const POLE = { pulled: "var(--board-key-3)", driven: "var(--board-key-2)" };
const poleOf = (isPulled: boolean) => (isPulled ? POLE.pulled : POLE.driven);

const WIDE = 1 - 2 * BOX_INSET;
/** The room beside an arrow in its cell, and how high it hangs. */
const IN = 0.2;
export const HANG = 0.4;

/** Arrow heads on a face: they point at its middle, or away from it. */
function sign(on: OnFace, isIn: boolean, isTop: boolean) {
  const [tip, tail] = isIn ? [0.42, 0.2] : [0.15, 0.37];
  const head = (turn: OnFace) =>
    `${line([turn(tail, 0.35), turn(tip, 0.5), turn(tail, 0.65)])}Z`;
  return [
    head(on),
    head((a, b) => on(1 - a, b)),
    ...(isTop ? [head((a, b) => on(b, a)), head((a, b) => on(b, 1 - a))] : []),
  ].join("");
}

/** What the walker carries. */
export const MAGNET = (
  <g transform="translate(20.1 -14.1) rotate(12)">
    <path class="magnet-shoe is-edge" d="M-6 -8V0A6 6 0 0 0 6 0V-8" />
    <path class="magnet-shoe" d="M-6 -8V0A6 6 0 0 0 6 0V-8" />
    <path class="magnet-shoe is-tip" d="M-6 -8V-5M6 -8V-5" />
  </g>
);

type Metal = Pick<IsoItem, "via" | "nudge"> & {
  /** It comes to the magnet; the other kind flies away from it. */
  isPulled: boolean;
  /** Its color, where the usual one is too near to another piece's. */
  pole?: string;
};

/** A metal block with its sign on every side. */
export const metalOn = (
  id: string,
  [x, y, z]: Spot,
  { isPulled, pole = poleOf(isPulled), via, nudge }: Metal,
): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + 1, BOX_INSET),
  room: BOX_INSET,
  color: `color-mix(in oklab, ${pole} 78%, var(--board-cell))`,
  via,
  nudge,
  deco: (p) =>
    facesOf(p, WIDE, 1).map((on, i) => (
      <g key={i}>
        <path
          class="magnet-rim"
          d={`${line([on(0.08, 0.08), on(0.92, 0.08), on(0.92, 0.92), on(0.08, 0.92)])}Z`}
        />
        <path class="magnet-sign" d={sign(on, isPulled, i === 2)} />
      </g>
    )),
});

/** An arrow in the air of a cell: this way the block would fly. */
export function arrowOn(
  id: string,
  [x, y, z]: Spot,
  dir: Dir,
  isPulled: boolean,
  pole = poleOf(isPulled),
): IsoItem {
  const [dx, dy] = DELTA[dir];
  return {
    id,
    box: cellBox(x, y, z + HANG, z + HANG + 0.1, IN),
    deco: (at) => (
      <g class="magnet-way" style={{ stroke: ink(pole, 18) }}>
        {[-0.22, 0.12].map((off) => {
          const p = (along: number, side: number) =>
            at(
              0.5 - IN + dx * (off + along) - dy * side,
              0.5 - IN + dy * (off + along) + dx * side,
              0,
            );
          return (
            <path
              key={off}
              d={line([p(-0.06, -0.2), p(0.14, 0), p(-0.06, 0.2)])}
            />
          );
        })}
      </g>
    ),
  };
}

/**
 * How far the magnet reached for nothing: a line that fades. `from`: where the
 * walker stands; `cells`: how many it reached over; `n`: a new one for each try.
 */
export function Reach(props: {
  from: Spot;
  dir: Dir;
  cells: number;
  n: number;
  at: At;
}) {
  const { from, dir, cells, n, at } = props;
  const [x, y] = from;
  const z = from[2] + HANG;
  const [dx, dy] = DELTA[dir];
  const p = (far: number) => at(x + 0.5 + dx * far, y + 0.5 + dy * far, z);
  return (
    <path key={n} class="magnet-beam" d={line([p(0.3), p(cells + 0.5)])} />
  );
}
