import { Cut, Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The slice type's signature tile (Home cards, styleguide): a cylinder cut
// aslant, its upper half lifted off. Fixed shapes: it is eager (entry.ts), so
// it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-slice) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-slice))`;

export function SliceArt({ size = 48 }: ArtProps) {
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
        stroke-width="0.9"
        stroke-linejoin="round"
        style={{ stroke: dark(34) }}
      >
        <path
          d="M8 35V40A16 5.500 0 0 0 40 40V21Z"
          style={{ fill: "var(--accent-slice)" }}
        />
        <ellipse
          rx="16"
          ry="5.500"
          transform="translate(24 28) skewY(-23.63)"
          style={{ fill: "var(--surface)" }}
        />
        <path
          d="M8 8V23C8 26.040 15.160 25.590 24 21.500C32.840 17.410 40 12.040 40 9V8Z"
          style={{ fill: "var(--accent-slice)" }}
        />
        <ellipse cx="24" cy="8" rx="16" ry="5.500" style={{ fill: mix(58) }} />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a slice of cheese. */
export const sliceMedal: MedalShape = {
  body: (
    <path d="M12 28C12 26 13 25 15 23.500L48 5.500C50 4.300 52 4 54 4C72 4 84 13 84 28V67A5 5 0 0 1 79 72H17A5 5 0 0 1 12 67Z" />
  ),
  mark: (
    <>
      <Cut d="M12 30H84" width={3} />
      <Hole d="M65 57a7.500 7.500 0 1 0 15 0a7.500 7.500 0 1 0-15 0ZM17 60a6 6 0 1 0 12 0a6 6 0 1 0-12 0ZM34 61.500a4 4 0 1 0 8 0a4 4 0 1 0-8 0ZM58 14.500a5 3.500 0 1 0 10 0a5 3.500 0 1 0-10 0Z" />
    </>
  ),
};
