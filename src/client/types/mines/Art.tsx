import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The mines type's signature tile (Home cards, styleguide): three closed cells
// in a corner, one with a flag, and the numbers around them. Not a real level.
// Eager (entry.ts), so it imports nothing heavy.

const MINES = "var(--accent-mines)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${MINES} ${part}%, var(${into}))`;

export function MinesArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        width="48"
        height="48"
        rx="10.5"
        style={{ fill: mix(16, "--surface") }}
      />
      <rect
        x="2.2"
        y="2.2"
        width="43.6"
        height="43.6"
        rx="8.3"
        stroke-width="1.2"
        style={{
          fill: "var(--surface)",
          stroke: "color-mix(in oklab, var(--navy-600) 35%, var(--surface))",
        }}
      />
      <path
        d="M8.300 2.800H45.200V24H24V45.200H8.300A5.500 5.500 0 0 1 2.800 39.700V8.300A5.500 5.500 0 0 1 8.300 2.800Z"
        style={{ fill: mix(24, "--surface") }}
      />
      <path
        d="M24 2.800V45.200M2.800 24H45.200"
        stroke-width="1"
        style={{ fill: "none", stroke: mix(30, "--surface") }}
      />
      <path
        d="M10.400 6.800L19.400 10.600L10.400 14.400Z"
        stroke-width="1.6"
        stroke-linejoin="round"
        style={{ fill: "var(--coral)", stroke: "var(--coral)" }}
      />
      <path
        d="M10.200 6.200V20.600M7 20.600H13.400"
        stroke-width="2"
        stroke-linecap="round"
        style={{ fill: "none", stroke: MINES }}
      />
      <path
        d="M31.200 31.300A3.700 3.700 0 1 1 37.800 33.600L31 40.700H38.600"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ fill: "none", stroke: MINES }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a round mine with its fuse. */
export const minesMedal: MedalShape = {
  body: (
    <>
      <circle cx="45" cy="42.500" r="29.300" />
      <path d="M57.500 13.500L64 7.500A3.500 3.500 0 0 1 69 7.700L79 18.400A3.500 3.500 0 0 1 78.800 23.400L72.500 29.200Z" />
      <path d="M72 11C75 5.500 80 4 86 6A3 3 0 0 1 84.300 11.800C80.500 10.600 78.500 11.500 77 14.500Z" />
    </>
  ),
};
