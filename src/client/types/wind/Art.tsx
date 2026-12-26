import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The wind type's signature tile (Home cards, styleguide): the walker with its
// wings open over the gusts of a fan. Fixed shapes: it is eager (entry.ts), so
// it imports nothing heavy.

const mix = (part: number) =>
  `color-mix(in oklab, var(--accent-wind) ${part}%, var(--surface))`;
const dark = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--accent-wind))`;

/** The right one of a pair, from a body round 0,0; about 18 by 14 units. */
const WING =
  "M5 1C7 -7 13 -11.500 20 -11C21.500 -10.800 21.700 -9.600 20.700 -8.600C22 -7.200 21 -5.200 18.800 -4.800C19.600 -2.800 17.200 -1 14.600 -1.300C13 1.300 9 3 5 1Z";

export function WindArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(22) }} />
      <path
        d="M14 38Q24 31 34 38M14 44.500Q24 37.500 34 44.500"
        fill="none"
        stroke-width="2.600"
        stroke-linecap="round"
        style={{ stroke: mix(70) }}
      />
      <g transform="translate(24 21)">
        {[-1, 1].map((side) => (
          <path
            key={side}
            d={WING}
            transform={`scale(${side} 1)`}
            stroke-width="1"
            stroke-linejoin="round"
            style={{ fill: "var(--surface)", stroke: dark(12) }}
          />
        ))}
        <path
          d="M-8.500 6.500V-2A8.500 8.500 0 0 1 8.500 -2V6.500A8.500 4 0 0 1 -8.500 6.500Z"
          style={{ fill: "var(--accent-wind)" }}
        />
        <path
          d="M-8.500 3.500A8.500 4 0 0 0 8.500 3.500V6.500A8.500 4 0 0 1 -8.500 6.500Z"
          style={{ fill: dark(28) }}
        />
        {[-3, 3].map((x) => (
          <g key={x}>
            <circle cx={x} cy={-1.5} r="2.300" style={{ fill: "#fff" }} />
            <circle cx={x} cy={-1.1} r="1.200" style={{ fill: "var(--ink)" }} />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** The shape of the type's badges: the hub and the blades of a fan. */
export const windMedal: MedalShape = {
  body: (
    <>
      {[45, 135, 225, 315].map((turn) => (
        <path
          key={turn}
          transform={`rotate(${turn} 48 38)`}
          d="M48 38C36 27 34 8 47 2C60 -1 70 8 65 17C61 24 53 27 48 38Z"
        />
      ))}
      <circle cx="48" cy="38" r="9" />
    </>
  ),
};
