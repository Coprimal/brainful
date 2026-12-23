import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The sight type's signature tile (Home cards, styleguide): a rounded square
// in a soft Lines of Sight tint, and an eye with a shape in it. Not a real
// level. Eager (entry.ts), so it imports nothing heavy.

const mix = (part: number, into: string) =>
  `color-mix(in oklab, var(--accent-sight) ${part}%, var(${into}))`;

export function SightArt({ size = 48 }: ArtProps) {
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
      <path
        d="M4.500 24C9 15.500 16 11 24 11S39 15.500 43.500 24C39 32.500 32 37 24 37S9 32.500 4.500 24Z"
        stroke-width="1.6"
        stroke-linejoin="round"
        style={{ fill: "var(--surface)", stroke: mix(70, "--surface") }}
      />
      <circle cx="24" cy="24" r="10" style={{ fill: "var(--accent-sight)" }} />
      <path
        d="M24 18.800L29 27.300H19Z"
        stroke-width="1.6"
        stroke-linejoin="round"
        style={{ fill: "var(--sun)", stroke: "var(--sun)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a pair of binoculars. */
export const sightMedal: MedalShape = {
  body: (
    <path d="M24 9A5 5 0 0 1 29 4H37A5 5 0 0 1 42 9V13.500H54V9A5 5 0 0 1 59 4H67A5 5 0 0 1 72 9V18C78 29 84 42 84 58A14 14 0 0 1 70 72H66A12 12 0 0 1 54.500 63H41.500A12 12 0 0 1 30 72H26A14 14 0 0 1 12 58C12 42 18 29 24 18Z" />
  ),
};
