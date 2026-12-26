import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The faces type's signature tile (Home cards, styleguide): a small cube with
// its upper layer caught in the middle of a turn. Fixed shapes: it is eager
// (entry.ts), so it imports nothing heavy.

const mix = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--accent-faces) ${part}%, ${into})`;

/** The lower layer, then the upper one: its body, and its colored tiles on the
 * front, on the right and on top. */
const LAYERS = [
  {
    body: [
      "M42.6 34.9L25.6 45.7L25.6 34.5L42.6 23.7z",
      "M5.4 36.7L5.4 25.5L25.6 34.5L25.6 45.7z",
      "M25.6 34.5L5.4 25.5L22.4 14.7L42.6 23.7z",
    ],
    tiles: [
      "M6.4 36.0L6.4 27.0L14.5 30.6L14.5 39.6zM16.5 40.5L16.5 31.5L24.6 35.1L24.6 44.1z",
      "M41.8 34.4L35.0 38.7L35.0 29.7L41.8 25.4zM33.3 39.7L26.5 44.0L26.5 35.1L33.3 30.8z",
      "",
    ],
  },
  {
    body: [
      "M15.5 33.4L15.5 22.2L40.7 17.9L40.7 29.1z",
      "M7.3 20.1L7.3 8.9L15.5 22.2L15.5 33.4z",
      "M32.5 4.6L40.7 17.9L15.5 22.2L7.3 8.9z",
    ],
    tiles: [
      "M7.8 19.6L7.8 10.7L11.0 16.0L11.0 25.0zM11.8 26.3L11.8 17.3L15.1 22.7L15.1 31.6z",
      "M39.4 28.2L29.3 29.9L29.3 21.0L39.4 19.2zM26.8 30.4L16.8 32.1L16.8 23.1L26.8 21.4z",
      "M31.6 5.4L34.9 10.8L24.8 12.5L21.6 7.2zM19.1 7.6L22.3 12.9L12.3 14.7L9.0 9.3zM35.7 12.1L39.0 17.4L28.9 19.2L25.7 13.8zM23.2 14.3L26.4 19.6L16.4 21.3L13.1 16.0z",
    ],
  },
];
const BODY = [mix(74, "var(--ink)"), mix(86, "var(--ink)"), mix(100)];
const TILES = ["var(--coral)", "var(--sky)", "var(--sun)"];

export function FacesArt({ size = 48 }: ArtProps) {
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

/** The shape of the type's badges: a side of the cube, its upper row on its
 * way out. */
export const facesMedal: MedalShape = {
  body: (
    <path d="M27 4H79A5 5 0 0 1 84 9V20A5 5 0 0 1 79 25H74V67A5 5 0 0 1 69 72H17A5 5 0 0 1 12 67V30A5 5 0 0 1 17 25H22V9A5 5 0 0 1 27 4Z" />
  ),
  mark: (
    <>
      <Cut d="M12 26.500H84" width={3} />
      <Cut
        d="M42.500 4V25M63.500 4V25M32.500 28V72M53.500 28V72M12 50H74"
        width={3}
      />
    </>
  ),
};
