import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The twins type's signature tile (Home cards, styleguide): two walkers alike,
// each on its own block, both on the way to the right. Fixed shapes: it is
// eager (entry.ts), so it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-twins) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-twins))`;

/** A block and who stands on it, round the middle of the block's top. */
const One = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <g stroke-width="0.5" stroke-linejoin="round" style={{ stroke: dark(30) }}>
      <path
        d="M-11.500 0L0 5.500V15L-11.500 9.500z"
        style={{ fill: mix(80) }}
      />
      <path d="M11.500 0L0 5.500V15L11.500 9.500z" style={{ fill: dark(16) }} />
      <path
        d="M0 -5.500L11.500 0L0 5.500L-11.500 0z"
        style={{ fill: mix(38) }}
      />
    </g>
    <path
      d="M-6 -1V-8.500a6 6 0 0 1 12 0V-1a6 3 0 0 1-12 0z"
      style={{ fill: "var(--sun)" }}
    />
    <path
      d="M-6 -4a6 3 0 0 0 12 0v2.600a6 3 0 0 1-12 0z"
      style={{ fill: "var(--coral)" }}
    />
    <g style={{ fill: "var(--navy)" }}>
      <circle cx="0.300" cy="-8.400" r="1.150" />
      <circle cx="3.900" cy="-8.400" r="1.150" />
    </g>
  </g>
);

export function TwinsArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(22) }} />
      <One x={14.5} y={20} />
      <One x={33.5} y={29} />
    </svg>
  );
}

/** The shape of the type's badges: the two of them, looking the same way. */
export const twinsMedal: MedalShape = {
  body: (
    <>
      <path d="M8 72V23a19.500 19.500 0 0 1 39 0V72z" />
      <path d="M49 72V23a19.500 19.500 0 0 1 39 0V72z" />
      <rect x="40" y="12" width="16" height="60" />
    </>
  ),
  mark: (
    <Hole d="M22.500 24a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0-6.400 0ZM33 24a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0-6.400 0ZM66.500 24a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0-6.400 0ZM77 24a3.200 3.200 0 1 0 6.400 0a3.200 3.200 0 1 0-6.400 0Z" />
  ),
};
