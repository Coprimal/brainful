import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The acorn type's signature tile (Home cards, styleguide): an acorn swings on
// a rope over a basket. Not a real level. Fixed shapes: it is eager (entry.ts),
// so it imports nothing heavy (no Shapes, no CSS).

/** Smallest size (px) that still draws the basket's weave. */
const MIN_DETAIL_PX = 40;

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-acorn) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--accent-acorn) ${part}%, var(--board-ink))`;
/** The browns of the board (view.css). */
const wood = (part: number) =>
  `color-mix(in oklab, color-mix(in oklab, var(--board-lit) 80%, var(--board-mark-red)) ${part}%, var(--board-ink))`;

export function AcornArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(22) }} />
      <g transform="translate(26.4 6.5) rotate(14)">
        <path
          d="M0 2V-6.900"
          stroke-width="2.600"
          style={{ stroke: wood(62) }}
        />
        <path
          d="M-9.200 9C-9.600 16.500 -5.500 20.500 0 24C5.500 20.500 9.600 16.500 9.200 9Z"
          style={{ fill: wood(86) }}
        />
        <path
          d="M-12 9.500C-12.800 2.700 -6.500 0 0 0S12.800 2.700 12 9.500A1.200 1.200 0 0 1 10.800 10.600H-10.800A1.200 1.200 0 0 1 -12 9.500Z"
          style={{ fill: wood(42) }}
        />
      </g>
      <path
        d="M8 35H40L37.500 43.100A2.200 2.200 0 0 1 35.400 44.600H12.600A2.200 2.200 0 0 1 10.500 43.100Z"
        style={{ fill: mix(78) }}
      />
      {size >= MIN_DETAIL_PX && (
        <path
          d="M19.300 35L20.100 44.600M28.700 35L27.900 44.600M9.500 40H38.500"
          stroke-width="1.100"
          style={{ stroke: dark(74) }}
        />
      )}
      <path
        d="M6 34.600H42"
        stroke-width="3.400"
        stroke-linecap="round"
        style={{ stroke: dark(58) }}
      />
    </svg>
  );
}

/** The shape of the type's badges: an acorn, tilted so its cup's edge crosses
    the seams and never runs along one. */
export const acornMedal: MedalShape = {
  body: (
    <g transform="rotate(12 48 38)">
      <rect x="47" y="3.500" width="10" height="9" rx="2.500" />
      <path d="M15 27C13.500 14 30 10 48 10S82.500 14 81 27Z" />
      <path d="M23 36H73C75 55 62 63 53.500 66.500C50.500 67.700 50 71 48 71S45.500 67.700 42.500 66.500C34 63 21 55 23 36Z" />
    </g>
  ),
};
