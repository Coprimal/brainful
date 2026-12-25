import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The rails type's signature tile (Home cards, styleguide): a block on its
// rail, on the way to the other end. Fixed shapes: it is eager (entry.ts), so
// it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-rails) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-rails))`;

export function RailsArt({ size = 48 }: ArtProps) {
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
        stroke-linecap="round"
        style={{ stroke: dark(34) }}
        stroke-width="2.600"
      >
        <path d="M4 34.500L37 18M11 42.500L44 26" />
        <path
          d="M7.500 30.800L14.500 38.800M33.500 17.800L40.500 25.800M29 20L36 28"
          stroke-width="2"
        />
      </g>
      <path
        d="M32.500 5.500L43 10.500V22L32.500 27M32.500 5.500L22 10.500"
        fill="none"
        stroke-width="1.600"
        stroke-linecap="round"
        stroke-dasharray="2.600 3"
        style={{ stroke: dark(30) }}
      />
      <g
        stroke-width="0.7"
        stroke-linejoin="round"
        style={{ stroke: dark(48) }}
      >
        <path d="M6 15.500L18.500 21.500V39L6 33z" style={{ fill: mix(74) }} />
        <path
          d="M31 15.500L18.500 21.500V39L31 33z"
          style={{ fill: dark(12) }}
        />
        <path
          d="M18.500 9.500L31 15.500L18.500 21.500L6 15.500z"
          style={{ fill: mix(38) }}
        />
      </g>
      <path
        d="M20.800 31.600L25.300 29.400L25.300 26.200L29.400 26.800L25.300 33.400L25.300 31.800L20.800 34z"
        style={{ fill: "var(--surface)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a block with its arrow, over its rail. */
export const railsMedal: MedalShape = {
  body: (
    <>
      <rect x="27" y="5" width="42" height="49" rx="6" />
      <path d="M10 51h76v8h-6v10h-10v-10h-8v10h-10v-10h-8v10h-10v-10h-8v10h-10v-10h-6z" />
    </>
  ),
  mark: <Cut d="M35 28H62M53.5 19.5L62 28L53.5 36.5" width={5} />,
};
