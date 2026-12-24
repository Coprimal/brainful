import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The water type's signature tile (Home cards, styleguide): the hand wheel of a
// valve over the water, with a gem below. Fixed shapes: it is eager (entry.ts),
// so it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-water) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-water))`;
const SUN = "color-mix(in oklab, var(--ink) 30%, var(--sun))";

export function WaterArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(18) }} />
      <path d="M24 17V48" stroke-width="5" style={{ stroke: dark(40) }} />
      <path
        d="M35.500 34.500L38.200 31.500H43.300L46 34.500L40.750 41.500Z"
        style={{ fill: "var(--violet)" }}
      />
      <path
        d="M0 27.500C4 24.500 8 24.500 12 27.500S20 30.500 24 27.500 32 24.500 36 27.500 44 30.500 48 27.500V37.500A10.500 10.500 0 0 1 37.500 48H10.500A10.500 10.500 0 0 1 0 37.500Z"
        style={{ fill: mix(88), opacity: 0.78 }}
      />
      <path
        d="M5 36.500q3 -2.200 6 0t6 0M29 42q3 -2.200 6 0t6 0"
        fill="none"
        stroke-width="1.500"
        stroke-linecap="round"
        style={{ stroke: "var(--surface)" }}
      />
      <g style={{ fill: "var(--sun)", stroke: SUN }} stroke-width="1">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle
            key={a}
            cx="33.500"
            cy="14.500"
            r="2.900"
            transform={`rotate(${a} 24 14.500)`}
          />
        ))}
        <circle cx="24" cy="14.500" r="9.300" />
      </g>
      <circle
        cx="24"
        cy="14.500"
        r="5.900"
        stroke-width="1"
        style={{ fill: "var(--surface)", stroke: SUN }}
      />
      <path
        d="M24 9.500V19.500M19.700 12L28.300 17M19.700 17L28.300 12"
        stroke-width="1.700"
        style={{ stroke: SUN }}
      />
      <circle cx="24" cy="14.500" r="2.300" style={{ fill: SUN }} />
    </svg>
  );
}

/** The shape of the type's badges: a drop of water. */
export const waterMedal: MedalShape = {
  body: (
    <path d="M48 3C53 13 75 29 75 47A27 27 0 0 1 21 47C21 29 43 13 48 3Z" />
  ),
  mark: <Cut d="M65.500 53.500A18.500 18.500 0 0 1 54.500 64.400" width={4} />,
};
