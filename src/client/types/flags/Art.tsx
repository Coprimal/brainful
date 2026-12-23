import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The flags type's signature tile (Home cards, styleguide): a made-up flag in
// the wind, no country's. Eager (entry.ts), so it imports nothing heavy.

const FLAGS = "var(--accent-flags)";
/** The cloth, waving; its left edge is at the pole. */
const CLOTH =
  "M11 9.500C17 5.500 22 6.500 27 9S37.500 12.500 43.500 8.500V29.500C37.500 33.500 32 32.500 27 30S17 26.500 11 30.500z";

export function FlagsArt({ size = 48 }: ArtProps) {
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
        style={{ fill: `color-mix(in oklab, ${FLAGS} 13%, var(--surface))` }}
      />
      <path
        d="M9.500 6V43.500"
        stroke-width="3.200"
        stroke-linecap="round"
        style={{ stroke: "var(--navy)" }}
      />
      <path d={CLOTH} style={{ fill: FLAGS }} />
      <path
        d="M11 23.500C17 19.500 22 20.500 27 23S37.500 26.500 43.500 22.500V29.500C37.500 33.500 32 32.500 27 30S17 26.500 11 30.500z"
        style={{ fill: "var(--sky)" }}
      />
      <circle
        cx="19.500"
        cy="14.300"
        r="4.300"
        style={{ fill: "var(--sun)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a flag on its pole. */
export const flagsMedal: MedalShape = {
  body: (
    <>
      <path d="M14 9A5.500 5.500 0 0 1 25 9V67A5 5 0 0 1 20 72H19A5 5 0 0 1 14 67z" />
      <path d="M25 9C36 3 42 5 50 8.500S70 13 80 7.500Q84 5.500 84 10V44Q84 47 81 48.500C70 54 60 52 50 48.500S36 44 25 50z" />
    </>
  ),
};
