import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The tetra type's signature tile (Home cards, styleguide): the pyramid with
// its upper rows caught in the middle of a turn. Fixed shapes: it is eager
// (entry.ts), so it imports nothing heavy.

const mix = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--accent-tetra) ${part}%, ${into})`;

/** The lowest layer, then the rows over it: their bodies from the darkest
 * side, and the colored tiles of the right and the left side. */
const LAYERS = [
  {
    body: [
      "M26.9 30.9L27.8 44.7L44.8 26.8L38.3 18.9z",
      "M26.9 30.9L10.6 20.3L38.3 18.9z",
      "M26.9 30.9L27.8 44.7L3.2 28.8L10.6 20.3z",
    ],
    tiles: [
      "M38.9 20.8L39.5 31.0L43.7 26.6zM33.3 26.8L33.9 37.0L38.1 32.6zM27.6 32.8L28.2 43.0L32.4 38.6zM38.5 30.9L37.9 20.7L33.7 25.1zM32.8 36.9L32.2 26.6L28.0 31.1z",
      "M10.0 22.2L10.6 32.5L4.5 28.5zM18.2 27.5L18.8 37.8L12.7 33.8zM26.4 32.8L27.0 43.1L20.9 39.1zM12.0 32.2L11.3 22.0L17.4 25.9zM20.2 37.5L19.5 27.3L25.6 31.2z",
    ],
  },
  {
    body: [
      "M25.3 3.3L16.7 29.8L41.4 23.7z",
      "",
      "M25.3 3.3L16.7 29.8L17.7 16.7z",
    ],
    tiles: [
      "M33.6 15.5L30.5 25.3L39.6 23.0zM21.3 18.6L18.2 28.4L27.3 26.1zM25.6 5.3L22.4 15.1L31.5 12.9zM28.7 24.7L31.9 14.9L22.8 17.2z",
      "M20.8 11.7L17.6 21.5L18.0 16.7zM20.3 18.3L17.1 28.1L17.5 23.2zM24.6 5.0L21.4 14.8L21.8 10.0zM17.9 21.5L21.1 11.7L20.7 16.6z",
    ],
  },
];
const BODY = [mix(72, "var(--ink)"), mix(90, "var(--ink)"), mix(100)];
const TILES = ["var(--sun)", "var(--sky)"];

export function TetraArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(24) }} />
      {LAYERS.map(({ body, tiles }) => (
        <g key={body[0]} stroke-width="0.8" stroke-linejoin="round">
          {body.map((d, i) => (
            <path key={d} d={d} style={{ fill: BODY[i], stroke: BODY[0] }} />
          ))}
          {tiles.map((d, i) => (
            <path key={d} d={d} style={{ fill: TILES[i], stroke: TILES[i] }} />
          ))}
        </g>
      ))}
    </svg>
  );
}

/** The shape of the type's badges: the pyramid, its upper part on its way round. */
export const tetraMedal: MedalShape = {
  body: (
    <>
      <path d="M50.5 6.8Q55.5 1.9 57.6 8.6L68.9 44.5Q71.1 51.1 64.3 49.5L25.4 39.8Q18.7 38.1 23.7 33.2Z" />
      <path d="M17.4 57.3Q20.0 53.0 25.0 53.0L71.0 53.0Q76.0 53.0 78.6 57.3L85.4 68.7Q88.0 73.0 83.0 73.0L13.0 73.0Q8.0 73.0 10.6 68.7Z" />
    </>
  ),
};
