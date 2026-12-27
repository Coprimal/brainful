import { cellBox, UNIT } from "../../../core/iso.ts";
import { BOX_INSET } from "../../../core/room.ts";
import { line, xy } from "../faces.ts";
import type { At, IsoItem } from "../IsoPicture";
import { printed } from "../RoomPieces";
import "./bubble.css";

// The bubble round a crate, the signs on one that a bubble can lift and the
// shade under it in the air, drawn once for every type that has them.

const WIDE = 1 - 2 * BOX_INSET;
/** The bubble goes clear round a crate. */
const ROUND = 0.75 * UNIT;
/** The half width of the sign on a crate. */
const SIGN = 0.29;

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

/**
 * Printed on every side of a crate that a bubble can lift, and on its top while a
 * tap there does it too: a bubble, or a burst on the crate that is in one.
 * `digit`: its key.
 */
export function Signs(props: {
  at: At;
  digit: number;
  isUp: boolean;
  hasTop: boolean;
}) {
  return printed(props.at, props.hasTop, () => (
    <>
      <circle
        class={props.isUp ? "bubble-sign is-up" : "bubble-sign"}
        cx={50}
        cy={50}
        r={100 * SIGN}
      />
      <path
        class="bubble-sign__mark"
        d={
          props.isUp
            ? "M50 41V31M50 59V69M41 50H31M59 50H69M43.600 43.600L36.600 36.600M56.400 56.400L63.400 63.400M43.600 56.400L36.600 63.400M56.400 43.600L63.400 36.600"
            : "M32 46A18.500 18.500 0 0 1 46 32"
        }
      />
      <text class="bubble-sign__key" x={50} y={64}>
        {props.digit}
      </text>
    </>
  ));
}

/** The bubble round a crate, `at` being that of the crate. */
export const bubbleRound = (at: At) => (
  <g transform={`translate(${xy(at(WIDE / 2, WIDE / 2, 0.5))})`}>
    <g class="bubble-ball">
      <Bubble r={ROUND} />
    </g>
  </g>
);

/** The shade of a crate in the air, where it would land. */
export const bubbleShadeOn = (
  id: string,
  [x, y, z]: readonly [number, number, number],
): IsoItem => ({
  id,
  box: cellBox(x, y, z, z, BOX_INSET),
  room: BOX_INSET,
  ghost: true,
  deco: (at) => (
    <path
      class="bubble-shade"
      d={`${line([at(0, 0, 0), at(WIDE, 0, 0), at(WIDE, WIDE, 0), at(0, WIDE, 0)])}Z`}
    />
  ),
});
