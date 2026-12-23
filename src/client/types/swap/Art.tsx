import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The swap type's signature tile (Home cards, styleguide): two pieces that
// trade places. Not a real level. Eager (entry.ts), so it imports nothing
// heavy.

const SWAP = "var(--accent-swap)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${SWAP} ${part}%, var(${into}))`;

export function SwapArt({ size = 48 }: ArtProps) {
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
        style={{ fill: mix(18, "--surface") }}
      />
      <path
        d="M9.500 14.500C13 4.500 33.500 4.500 38 13.800M39.700 7.700L38.500 14.500L31.800 12.600M38.500 33.500C35 43.500 14.500 43.500 10 34.200M8.300 40.300L9.500 33.500L16.200 35.400"
        stroke-width="2.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ fill: "none", stroke: "var(--navy-600)" }}
      />
      <circle
        cx="13"
        cy="24"
        r="8.600"
        style={{ fill: mix(82, "--navy-600") }}
      />
      <circle
        cx="13"
        cy="24"
        r="4.300"
        stroke-width="1.900"
        style={{ fill: "none", stroke: "var(--surface)" }}
      />
      <circle cx="35" cy="24" r="8.600" style={{ fill: "var(--sun)" }} />
      <circle cx="35" cy="24" r="2.700" style={{ fill: "var(--surface)" }} />
    </svg>
  );
}

/** The shape of the type's badges: two arrows that go opposite ways. */
export const swapMedal: MedalShape = {
  body: (
    <path d="M56 6.500A3.400 3.400 0 0 1 61.800 4.100L82.300 20.500A4.500 4.500 0 0 1 82.300 27.500L64 42.200V44A5 5 0 0 1 59 49H40V69.500A3.400 3.400 0 0 1 34.200 71.900L13.700 55.500A4.500 4.500 0 0 1 13.700 48.500L32 33.800V32A5 5 0 0 1 37 27H56Z" />
  ),
};
