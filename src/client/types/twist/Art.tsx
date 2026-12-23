import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The twist type's signature tile (Home cards, styleguide): a block caught in
// the middle of its turn. Not a real level. Eager (entry.ts), so it imports
// nothing heavy.

const TWIST = "var(--accent-twist)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${TWIST} ${part}%, var(${into}))`;
const DARK = mix(85, "--surface");
const SOFT = mix(42, "--surface");

/** The block's tiles, round its dot. */
const TILES = [
  { x: -15.6, y: -15.6, fill: DARK },
  { x: 0.6, y: -15.6, fill: "var(--sun)" },
  { x: -15.6, y: 0.6, fill: SOFT },
  { x: 0.6, y: 0.6, fill: DARK },
];

export function TwistArt({ size = 48 }: ArtProps) {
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
      <g transform="translate(24 24) rotate(24)">
        {TILES.map(({ x, y, fill }) => (
          <rect
            key={`${x} ${y}`}
            x={x}
            y={y}
            width="15"
            height="15"
            rx="3.4"
            style={{ fill }}
          />
        ))}
      </g>
      <circle
        cx="24"
        cy="24"
        r="3.800"
        stroke-width="2"
        style={{ fill: "var(--surface)", stroke: "var(--navy-600)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: an arrow once round. */
export const twistMedal: MedalShape = {
  body: (
    <path d="M77.2 51.0A32 32 0 1 1 76.0 22.5L83.4 18.4L71.8 40.9L51.9 35.8L58.9 31.9A12.5 12.5 0 1 0 59.4 43.1z" />
  ),
};
