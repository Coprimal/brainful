import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The ink type's signature tile (Home cards, styleguide): a drop that fell two
// days ago and its ink, a ring for each day. Fixed shapes: it is eager (entry.ts),
// so it imports nothing heavy (no Shapes, no CSS).

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-ink) ${part}%, var(--surface))`;

export function InkArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(14) }} />
      <ellipse cx="24" cy="32" rx="20" ry="11.5" style={{ fill: mix(30) }} />
      <ellipse cx="24" cy="32" rx="13" ry="7" style={{ fill: mix(55) }} />
      <path
        d="M24 4.500C26.200 11 35 14.800 35 23A11 11 0 0 1 13 23C13 14.800 21.800 11 24 4.500Z"
        style={{ fill: "var(--accent-ink)" }}
      />
      <path
        d="M20.400 20.200A3.600 3.600 0 1 1 26.800 22.500L20.500 28.300H27.700"
        fill="none"
        stroke-width="2.700"
        stroke-linecap="round"
        stroke-linejoin="round"
        style={{ stroke: "var(--surface)" }}
      />
    </svg>
  );
}

/**
 * The shape of the type's badges: the spot of a drop after one day. Its arms
 * are broad, or the tabs of the seams would cut them off.
 */
export const inkMedal: MedalShape = {
  body: (
    <path d="M57.5 4.5Q65 4.5 65 12L65 13.5Q65 21 72.5 21L74 21Q81.5 21 81.5 28.5L81.5 47.5Q81.5 55 74 55L72.5 55Q65 55 65 62.5L65 64Q65 71.5 57.5 71.5L38.5 71.5Q31 71.5 31 64L31 62.5Q31 55 23.5 55L22 55Q14.5 55 14.5 47.5L14.5 28.5Q14.5 21 22 21L23.5 21Q31 21 31 13.5L31 12Q31 4.5 38.5 4.5Z" />
  ),
};
