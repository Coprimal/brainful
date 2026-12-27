import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The gears type's signature tile (Home cards, styleguide): the motor's blue
// gear turns the gold gear of a bell. Not a real level. Fixed shapes: it is
// eager (entry.ts), so it imports nothing heavy (no drawings, no CSS).

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-gears) ${part}%, var(--surface))`;
/** The board's motor and bell. */
const MOTOR = "#5b8fc9";
const BELL = "#eebd3e";
const BELL_DARK = "#c9962a";
const FACE = "#fff7df";

export function GearsArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(24) }} />
      {/* 6 and 9 teeth of one pitch: a tooth of the blue gear stands in a gap of
          the gold one */}
      <path
        d="M19.51 16.67L22.05 19.56L19.56 22.05L16.67 19.51L13.35 20.4L12.12 24.05L8.71 23.13L9.47 19.36L7.04 16.93L3.27 17.69L2.35 14.28L6 13.05L6.89 9.73L4.35 6.84L6.84 4.35L9.73 6.89L13.05 6L14.28 2.35L17.69 3.27L16.93 7.04L19.36 9.47L23.13 8.71L24.05 12.12L20.4 13.35Z"
        fill={MOTOR}
      />
      <path
        d="M2 -12L-7 2H-1L-2 12L7 -2H1Z"
        transform="translate(13.200 13.200) scale(.46)"
        fill="#fff"
      />
      <path
        d="M22.87 20.12L21.63 16.51L24.88 15L26.84 18.27L30.71 17.94L32.08 14.37L35.54 15.3L34.94 19.07L38.13 21.3L41.47 19.44L43.52 22.38L40.64 24.88L41.64 28.64L45.39 29.36L45.08 32.94L41.26 33L39.62 36.52L42.03 39.49L39.49 42.03L36.52 39.62L33 41.26L32.94 45.08L29.36 45.39L28.64 41.64L24.88 40.64L22.38 43.52L19.44 41.47L21.3 38.13L19.07 34.94L15.3 35.54L14.37 32.08L17.94 30.71L18.27 26.84L15 24.88L16.51 21.63L20.12 22.87Z"
        fill={BELL}
      />
      <circle cx="29.800" cy="29.800" r="9.200" fill={FACE} />
      <g transform="translate(29.800 30.800) scale(.82)" fill={BELL_DARK}>
        <path d="M-7 4C-5 2 -5.500 -1 -5 -3.500C-4.500 -7 -2 -8.500 0 -8.500S4.500 -7 5 -3.500C5.500 -1 5 2 7 4Z" />
        <circle cy="6.200" r="2" />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a gear with a round hole. The seams run out
    through the gaps between its teeth; the hole is in the body, since a mark's
    halo would cut into the seams' tabs. */
export const gearsMedal: MedalShape = {
  body: (
    <>
      <path d="M71.6 42.3L79.6 45.6L75.7 55L67.7 51.6L61.6 57.7L65 65.7L55.6 69.6L52.3 61.6L43.7 61.6L40.4 69.6L31 65.7L34.4 57.7L28.3 51.6L20.3 55L16.4 45.6L24.4 42.3L24.4 33.7L16.4 30.4L20.3 21L28.3 24.4L34.4 18.3L31 10.3L40.4 6.4L43.7 14.4L52.3 14.4L55.6 6.4L65 10.3L61.6 18.3L67.7 24.4L75.7 21L79.6 30.4L71.6 33.7Z" />
      <Hole d="M38.500 38a9.500 9.500 0 1 0 19 0a9.500 9.500 0 1 0 -19 0Z" />
    </>
  ),
};
