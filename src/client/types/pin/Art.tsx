import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The pin type's signature tile (Home cards, styleguide): in a white room a
// slanted pin holds an acorn over a basket. Not a real level. Fixed shapes: it
// is eager (entry.ts), so it imports nothing heavy (no drawings, no CSS).

/** Smallest size (px) that still draws the basket's weave. */
const MIN_DETAIL_PX = 40;

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-pin) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--accent-pin) ${part}%, var(--board-ink))`;
/** The browns of the board (board/nut.css). */
const wood = (part: number) =>
  `color-mix(in oklab, color-mix(in oklab, var(--board-lit) 80%, var(--board-mark-red)) ${part}%, var(--board-ink))`;

export function PinArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(46) }} />
      <path
        d="M7 9A5 5 0 0 1 12 4H31A5 5 0 0 1 36 9V30Q36 32 34 32H31V38H12V32Q12 30.500 10.500 29.500L8 27.500Q7 26.500 7 25Z"
        style={{ fill: "var(--board-cell)" }}
      />
      <g transform="translate(20.600 23.600) rotate(14) scale(.7) translate(0 -24)">
        <path d="M0 2V-5" stroke-width="3.400" style={{ stroke: wood(42) }} />
        <path
          d="M-9.200 9C-9.600 16.500 -5.500 20.500 0 24C5.500 20.500 9.600 16.500 9.200 9Z"
          style={{ fill: wood(84) }}
        />
        <path
          d="M-12 9.500C-12.800 2.700 -6.500 0 0 0S12.800 2.700 12 9.500A1.200 1.200 0 0 1 10.800 10.600H-10.800A1.200 1.200 0 0 1 -12 9.500Z"
          style={{ fill: wood(42) }}
        />
      </g>
      <g
        stroke-width="3.200"
        stroke-linecap="round"
        style={{ stroke: dark(62) }}
      >
        <path d="M5 21.500L36.500 29.400" />
        <circle cx="40.200" cy="30.300" r="3.800" style={{ fill: mix(46) }} />
      </g>
      <path
        d="M8.500 37H34.500L32.400 43.300A2 2 0 0 1 30.500 44.600H12.500A2 2 0 0 1 10.600 43.300Z"
        style={{
          fill: "color-mix(in oklab, var(--board-lit) 78%, var(--board-cell))",
        }}
      />
      <path
        d="M7 36.600H36"
        stroke-width="3"
        stroke-linecap="round"
        style={{ stroke: wood(62) }}
      />
      {size >= MIN_DETAIL_PX && (
        <path
          d="M17.500 38.500L18.200 44.600M25.500 38.500L24.800 44.600M10.500 41.200H32.500"
          stroke-width="1"
          style={{ stroke: wood(62) }}
        />
      )}
    </svg>
  );
}

/** The shape of the type's badges: a ring pin, tilted so its rod never runs along
    a seam. The bar behind the ring and the hole in the tip keep it from looking
    like a magnifying glass. */
export const pinMedal: MedalShape = {
  body: (
    <>
      <path
        d="M4 31H42V24a3 3 0 0 1 3 -3h3a3 3 0 0 1 3 3V52a3 3 0 0 1 -3 3h-3a3 3 0 0 1 -3 -3V45H4a7 7 0 0 1 0 -14Z"
        transform="rotate(-38 48 38)"
      />
      <circle cx="66.500" cy="23.500" r="18.500" />
    </>
  ),
  mark: (
    <>
      <Hole d="M56 23.500a10.500 10.500 0 1 0 21 0a10.500 10.500 0 1 0 -21 0Z" />
      <Hole d="M15.400 61.600a2.600 2.600 0 1 0 5.200 0a2.600 2.600 0 1 0 -5.200 0Z" />
    </>
  ),
};
