import type { MedalShape } from "../../badges/Medal";
import { Hole } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The climb type's signature tile (Home cards, styleguide): a crate as the step
// up to a flag on a high block, seen as on the board. Fixed polygons: it is
// eager (entry.ts), so it imports nothing heavy.

const mix = (part: number, color = "--accent-climb") =>
  `color-mix(in oklab, var(${color}) ${part}%, var(--surface))`;
const dark = (part: number, color: string) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(${color}))`;

/** Top, left side, right side. */
const BLOCK = [mix(70), dark(12, "--accent-climb"), dark(28, "--accent-climb")];
const FLOOR = [mix(34), mix(60), mix(72)];
const CRATE = ["var(--sun)", dark(12, "--sun"), dark(26, "--sun")];

/** From back to front. */
const FACES = [
  ["30 26.7L24 34L24 19.1L30 11.7", BLOCK[2]],
  ["13.6 29.8L24 34L24 19.1L13.6 14.8", BLOCK[1]],
  ["19.6 7.4L30 11.7L24 19.1L13.6 14.8", BLOCK[0]],
  ["40.4 30.9L34.4 38.3L34.4 36.3L40.4 28.9", FLOOR[2]],
  ["24 34L34.4 38.3L34.4 36.3L24 32", FLOOR[1]],
  ["30 24.6L40.4 28.9L34.4 36.3L24 32", FLOOR[0]],
  ["24 34L18 41.4L18 39.4L24 32", FLOOR[2]],
  ["7.6 37.2L18 41.4L18 39.4L7.6 35.1", FLOOR[1]],
  ["13.6 27.7L24 32L18 39.4L7.6 35.1", FLOOR[0]],
  ["34.4 38.3L28.4 45.7L28.4 43.6L34.4 36.3", FLOOR[2]],
  ["18 41.4L28.4 45.7L28.4 43.6L18 39.4", FLOOR[1]],
  ["24 32L34.4 36.3L28.4 43.6L18 39.4", FLOOR[0]],
  ["23.2 32.2L17.8 38.8L17.8 32L23.2 25.3", CRATE[2]],
  ["8.4 35L17.8 38.8L17.8 32L8.4 28.1", CRATE[1]],
  ["13.8 21.5L23.2 25.3L17.8 32L8.4 28.1", CRATE[0]],
] as const;

export function ClimbArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(14) }} />
      {FACES.map(([d, fill]) => (
        <path
          key={d}
          d={`M${d}Z`}
          stroke-width="0.4"
          stroke-linejoin="round"
          style={{ fill, stroke: fill }}
        />
      ))}
      <path
        d="M10.6 27.7L21 25.8"
        stroke-width="1.2"
        stroke-linecap="round"
        style={{ stroke: dark(26, "--sun") }}
      />
      <path
        d="M20 11.500V3"
        stroke-width="1.700"
        stroke-linecap="round"
        style={{ stroke: "var(--navy)" }}
      />
      <path
        d="M20.600 2.800C23 1.800 25 2 26.700 2.800S30 4 31.600 2.800V8.600C29.900 9.800 28.300 9.400 26.700 8.600S22.900 7.600 20.600 8.600Z"
        style={{ fill: "var(--coral)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: the walker, up on a crate. */
export const climbMedal: MedalShape = {
  body: (
    <>
      <path d="M26 26V18A14 14 0 0 1 40 4H56A14 14 0 0 1 70 18V26Z" />
      <rect x="15" y="23" width="66" height="49" rx="8" />
    </>
  ),
  mark: (
    <Hole d="M33.900 12.500a2.600 2.600 0 1 0 5.200 0a2.600 2.600 0 1 0-5.200 0ZM56.900 12.500a2.600 2.600 0 1 0 5.200 0a2.600 2.600 0 1 0-5.200 0Z" />
  ),
};
