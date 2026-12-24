import type { MedalShape } from "../../badges/Medal";
import { Hole } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The shadow type's signature tile (Home cards, styleguide): a small building
// in a corner, with its shadows on both walls. Fixed polygons: it is eager
// (entry.ts), so it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-shadow) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--sun))`;

const [WALL_L, WALL_R, FLOOR, SHADE] = [mix(16), mix(6), mix(26), mix(68)];
const [TOP, LEFT, RIGHT] = ["var(--sun)", dark(12), dark(26)];

/** From back to front. */
const FACES = [
  ["21.5 17.2L4.6 32.5L4.6 17.8L21.5 2.5", WALL_L],
  ["21.5 17.2L43.2 29.1L43.2 14.5L21.5 2.5", WALL_R],
  ["21.5 17.2L43.2 29.1L26.3 44.5L4.6 32.5", FLOOR],
  ["10.4 27.3L4 33.1L4 21.3L10.4 15.6", SHADE],
  ["27.7 20.6L44 29.6L44 17.9L35.9 13.3L35.9 19.2L27.7 14.7", SHADE],
  ["24.7 35.2L18.3 41L18.3 35.1L24.7 29.3", RIGHT],
  ["10.1 36.5L18.3 41L18.3 35.1L10.1 30.6", LEFT],
  ["16.5 24.8L24.7 29.3L18.3 35.1L10.1 30.6", TOP],
  ["32.8 39.7L26.5 45.5L26.5 39.6L32.8 33.8", RIGHT],
  ["18.3 41L26.5 45.5L26.5 39.6L18.3 35.1", LEFT],
  ["24.7 29.3L32.8 33.8L26.5 39.6L18.3 35.1", TOP],
  ["32.8 33.8L26.5 39.6L26.5 33.8L32.8 28", RIGHT],
  ["18.3 35.1L26.5 39.6L26.5 33.8L18.3 29.2", LEFT],
  ["24.7 23.5L32.8 28L26.5 33.8L18.3 29.2", TOP],
] as const;

export function ShadowArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(10) }} />
      {FACES.map(([d, fill]) => (
        <path
          key={d}
          d={`M${d}Z`}
          stroke-width="0.4"
          stroke-linejoin="round"
          style={{ fill, stroke: fill }}
        />
      ))}
    </svg>
  );
}

/** The shape of the type's badges: a ghost, no more than a shadow. */
export const shadowMedal: MedalShape = {
  body: (
    <path d="M18 34A30 30 0 0 1 78 34V67C78 73 71 73 68 68C65 63 61 63 58 68C54 74 42 74 38 68C35 63 31 63 28 68C25 73 18 73 18 67Z" />
  ),
  mark: (
    <Hole d="M26.500 17a3.500 4.500 0 1 0 7 0a3.500 4.500 0 1 0-7 0ZM62.500 17a3.500 4.500 0 1 0 7 0a3.500 4.500 0 1 0-7 0Z" />
  ),
};
