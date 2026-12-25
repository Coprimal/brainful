import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The magnet type's signature tile (Home cards, styleguide): a horseshoe magnet
// that pulls a metal block. Fixed shapes: it is eager (entry.ts), so it imports
// nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-magnet) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-magnet))`;

const SHOE = "M-7.500 9V-1.500A7.500 7.500 0 0 1 7.500 -1.500V9";

export function MagnetArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(26) }} />
      <g
        stroke-width="0.6"
        stroke-linejoin="round"
        style={{ stroke: dark(40) }}
      >
        <path
          d="M17 25.500L30 31.500V45.500L17 39.500z"
          style={{ fill: mix(82) }}
        />
        <path
          d="M43 25.500L30 31.500V45.500L43 39.500z"
          style={{ fill: dark(16) }}
        />
        <path
          d="M30 19.500L43 25.500L30 31.500L17 25.500z"
          style={{ fill: mix(48) }}
        />
      </g>
      <g fill="none" transform="translate(15.500 14) rotate(-45)">
        <path d={SHOE} stroke-width="7.600" style={{ stroke: dark(45) }} />
        <path d={SHOE} stroke-width="6" style={{ stroke: "var(--coral)" }} />
        <path
          d="M-7.500 9V5M7.500 9V5"
          stroke-width="6"
          style={{ stroke: "var(--surface)" }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a horseshoe magnet with its two tips. */
export const magnetMedal: MedalShape = {
  body: (
    <>
      <path d="M13 54V38A35 35 0 0 1 83 38V54H59A11 11 0 0 0 37 54Z" />
      <path d="M13 59H37V72H13ZM59 59H83V72H59Z" />
    </>
  ),
};
