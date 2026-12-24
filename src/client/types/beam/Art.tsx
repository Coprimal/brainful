import { Cut, Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The beam type's signature tile (Home cards, styleguide): a mirror sends
// a beam up to a crystal. Fixed shapes: it is eager (entry.ts), so it
// imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-beam) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-beam))`;

export function BeamArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(24) }} />
      <g
        fill="none"
        stroke-linejoin="round"
        stroke-width="6.400"
        style={{ stroke: dark(34) }}
      >
        <path d="M0 30H28V16" />
        <path
          d="M0 30H28V16"
          stroke-width="4.600"
          style={{ stroke: "var(--surface)" }}
        />
      </g>
      <g
        stroke-width="0.9"
        stroke-linejoin="round"
        style={{ stroke: dark(34) }}
      >
        <path
          d="M17 41L39 19L44.500 24.500L22.500 46Z"
          style={{ fill: mix(78) }}
        />
        <path
          d="M17 41L39 19L41.500 21.500L19.500 43.300Z"
          style={{ fill: mix(45) }}
        />
        <path
          d="M28 2.500L18.500 12L25.500 14.500Z"
          style={{ fill: mix(12) }}
        />
        <path
          d="M28 2.500L25.500 14.500L37.500 12Z"
          style={{ fill: mix(50) }}
        />
        <path d="M28 23L18.500 12L25.500 14.500Z" style={{ fill: mix(65) }} />
        <path d="M28 23L25.500 14.500L37.500 12Z" style={{ fill: dark(8) }} />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a round mirror on its stand. */
export const beamMedal: MedalShape = {
  body: (
    <path d="M48 4A31 31 0 0 1 58 64.300V66H64A3 3 0 0 1 64 72H32A3 3 0 0 1 32 66H38V64.300A31 31 0 0 1 48 4Z" />
  ),
  mark: (
    <>
      <Cut
        d="M48 9.500A25.500 25.500 0 0 1 48 60.500A25.500 25.500 0 0 1 48 9.500Z"
        width={3}
      />
      <Hole d="M25.500 30L32 19L35 21L28.500 32ZM68.500 45L71.500 47L63 58L60 56Z" />
    </>
  ),
};
