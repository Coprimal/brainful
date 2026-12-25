import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The bubble type's signature tile (Home cards, styleguide): a crate that
// floats in a bubble. Fixed shapes: it is eager (entry.ts), so it imports
// nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-bubble) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-bubble))`;
const wood = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--sun-600) ${part}%, ${into})`;

export function BubbleArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(22) }} />
      <ellipse cx="24" cy="42" rx="11" ry="2.800" style={{ fill: mix(48) }} />
      <circle cx="24" cy="21" r="17.500" style={{ fill: mix(40) }} />
      <g
        stroke-width="0.6"
        stroke-linejoin="round"
        style={{ stroke: wood(60, "var(--ink)") }}
      >
        <path d="M14 16.500L24 21.500V32L14 27z" style={{ fill: wood(82) }} />
        <path
          d="M34 16.500L24 21.500V32L34 27z"
          style={{ fill: wood(80, "var(--ink)") }}
        />
        <path
          d="M24 11.500L34 16.500L24 21.500L14 16.500z"
          style={{ fill: wood(52) }}
        />
      </g>
      <circle
        cx="24"
        cy="21"
        r="17.500"
        fill="none"
        stroke-width="1.800"
        style={{ stroke: dark(0) }}
      />
      <path
        d="M10.500 16A14.400 14.400 0 0 1 17 8.500"
        fill="none"
        stroke-width="2.400"
        stroke-linecap="round"
        style={{ stroke: "var(--surface)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a bubble with its light, and a small one. */
export const bubbleMedal: MedalShape = {
  body: (
    <>
      <circle cx="43" cy="48" r="34" />
      <circle cx="82" cy="19" r="9.500" />
    </>
  ),
  mark: <Cut width={6} d="M19.500 46A23.500 23.500 0 0 1 41 24.600" />,
};
