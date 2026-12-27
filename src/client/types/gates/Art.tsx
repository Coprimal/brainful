import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The gates type's signature tile (Home cards, styleguide): a wooden gate whose
// bars are half down, and a clock in front of it. Fixed shapes: it is eager
// (entry.ts), so it imports nothing heavy (no drawings, no CSS).

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-gates) ${part}%, var(--surface))`;
const WOOD = "#b98a4e";
const METAL = "#8b98a8";
const CLOCK = "#4f86c0";

export function GatesArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(24) }} />
      <path d="M8 43V20A13 13 0 0 1 34 20V43Z" style={{ fill: mix(4) }} />
      <path
        d="M14.500 8V28.500M21 7V28.500M27.500 8V28.500M10 15H32M10 23H32"
        fill="none"
        stroke={METAL}
        stroke-width="2.400"
        stroke-linecap="round"
      />
      <path
        d="M8 43V20A13 13 0 0 1 34 20V38"
        fill="none"
        stroke={WOOD}
        stroke-width="5"
        stroke-linecap="round"
      />
      <circle cx="33.500" cy="32.500" r="12" style={{ fill: mix(24) }} />
      <circle
        cx="33.500"
        cy="32.500"
        r="8.800"
        fill="#fff"
        stroke={CLOCK}
        stroke-width="3"
      />
      <path
        d="M33.500 27.800V32.500L36.800 34.600"
        fill="none"
        stroke={CLOCK}
        stroke-width="2.200"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

/** The shape of the type's badges: an hourglass. */
export const gatesMedal: MedalShape = {
  body: (
    <>
      <rect x="17" y="4" width="62" height="12" rx="5" />
      <path d="M23 14H73C73 28 57 31 57 38C57 45 73 48 73 62H23C23 48 39 45 39 38C39 31 23 28 23 14Z" />
      <rect x="17" y="60" width="62" height="12" rx="5" />
    </>
  ),
};
