import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The cubes type's signature tile (Home cards, styleguide): a block of cubes
// with one missing at the front corner. Fixed polygons: it is eager (entry.ts),
// so it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-cubes) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-cubes))`;

const [TOP, LEFT, RIGHT] = [mix(62), "var(--accent-cubes)", dark(20)];

/** From back to front. */
const FACES = [
  ["24 2.500L32.7 8.700L24 14.800L15.3 8.7", TOP],
  ["6.6 33.200L15.3 39.300L15.3 30.200L6.6 24", LEFT],
  ["15.3 17.800L24 24L15.3 30.200L6.6 24", TOP],
  ["24 24L15.3 30.200L15.3 21L24 14.8", RIGHT],
  ["6.6 24L15.3 30.200L15.3 21L6.6 14.8", LEFT],
  ["15.3 8.700L24 14.800L15.3 21L6.6 14.8", TOP],
  ["41.4 33.200L32.7 39.300L32.7 30.200L41.4 24", RIGHT],
  ["32.7 17.800L41.4 24L32.7 30.200L24 24", TOP],
  ["41.4 24L32.7 30.200L32.7 21L41.4 14.8", RIGHT],
  ["24 24L32.7 30.200L32.7 21L24 14.8", LEFT],
  ["32.7 8.700L41.4 14.800L32.7 21L24 14.8", TOP],
  ["32.7 39.300L24 45.500L24 36.300L32.7 30.2", RIGHT],
  ["15.3 39.300L24 45.500L24 36.300L15.3 30.2", LEFT],
  ["24 24L32.7 30.200L24 36.300L15.3 30.2", TOP],
] as const;

export function CubesArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(24) }} />
      {FACES.map(([d, fill]) => (
        <path
          key={d}
          d={`M${d}Z`}
          stroke-width="0.7"
          stroke-linejoin="round"
          style={{ fill, stroke: dark(34) }}
        />
      ))}
    </svg>
  );
}

/** The shape of the type's badges: a rook, a tower built of blocks. */
export const cubesMedal: MedalShape = {
  body: (
    <path d="M14 4H31V12.5H38V4H58V12.5H65V4H82V18C82 23 79 25 75 25V53C75 57 84 57 84 62V68A4 4 0 0 1 80 72H16A4 4 0 0 1 12 68V62C12 57 21 57 21 53V25C17 25 14 23 14 18Z" />
  ),
};
