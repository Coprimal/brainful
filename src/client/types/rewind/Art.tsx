import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The rewind type's signature tile (Home cards, styleguide): a crate, the faint
// copy of it where it was, and the arrow back. Fixed shapes: it is eager
// (entry.ts), so it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-rewind) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-rewind))`;
const wood = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--sun-600) ${part}%, ${into})`;

/** The three sides of a crate round 0,0: left, right, top. */
const SIDES = [
  "M-10 -5L0 0V11L-10 6z",
  "M10 -5L0 0V11L10 6z",
  "M0 -10L10 -5L0 0L-10 -5z",
] as const;

export function RewindArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(22) }} />
      <g
        transform="translate(15 23)"
        stroke-width="1"
        stroke-linejoin="round"
        style={{ fill: mix(38), stroke: mix(78) }}
      >
        {SIDES.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g
        transform="translate(33 32)"
        stroke-width="0.6"
        stroke-linejoin="round"
        style={{ stroke: wood(60, "var(--ink)") }}
      >
        {SIDES.map((d, i) => (
          <path
            key={d}
            d={d}
            style={{
              fill: [wood(82), wood(80, "var(--ink)"), wood(52)][i],
            }}
          />
        ))}
      </g>
      <g
        fill="none"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: dark(12) }}
      >
        <path d="M35 17C33 9 25 5.500 18.500 8.500" />
        <path d="M22.500 3.500L17 9L23.500 13" />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: the sign for winding back. */
export const rewindMedal: MedalShape = {
  body: <path d="M9 38L54 5V25L85 5V71L54 51V71Z" />,
};
