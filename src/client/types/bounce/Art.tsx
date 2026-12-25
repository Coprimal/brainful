import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The bounce type's signature tile (Home cards, styleguide): a ball that a
// spring throws over a block. Fixed shapes: it is eager (entry.ts), so it
// imports nothing heavy.

const mix = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--accent-bounce) ${part}%, ${into})`;
const ball = (part: number, into = "var(--surface)") =>
  `color-mix(in oklab, var(--coral) ${part}%, ${into})`;
const steel = (part: number) =>
  `color-mix(in oklab, var(--ink) ${part}%, var(--surface))`;

export function BounceArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(30) }} />
      <g
        stroke-width="0.6"
        stroke-linejoin="round"
        style={{ stroke: mix(55, "var(--ink)") }}
      >
        <path
          d="M26 30.500L35 35V45.800L26 41.500z"
          style={{ fill: mix(88) }}
        />
        <path
          d="M44 30.500L35 35V45.800L44 41.500z"
          style={{ fill: mix(80, "var(--ink)") }}
        />
        <path d="M35 26L44 30.500L35 35L26 30.500z" style={{ fill: mix(58) }} />
      </g>
      <g fill="none" stroke-width="1.900" style={{ stroke: steel(58) }}>
        <ellipse cx="13" cy="41" rx="6.500" ry="2.500" />
        <ellipse cx="13" cy="37.500" rx="6.500" ry="2.500" />
        <ellipse cx="13" cy="34" rx="6.500" ry="2.500" />
      </g>
      <ellipse
        cx="13"
        cy="30"
        rx="9.500"
        ry="3.700"
        stroke-width="0.8"
        style={{ fill: "var(--sun)", stroke: steel(60) }}
      />
      <path
        d="M13 25C15 13 20 7.500 25 7"
        fill="none"
        stroke-width="2"
        stroke-linecap="round"
        stroke-dasharray="0.1 4"
        style={{ stroke: ball(75, "var(--ink)") }}
      />
      <circle
        cx="33"
        cy="12.500"
        r="8"
        stroke-width="0.8"
        style={{ fill: ball(100), stroke: ball(65, "var(--ink)") }}
      />
      <path
        d="M25.500 10C30 14 36 14 40.500 10"
        fill="none"
        stroke-width="1.100"
        style={{ stroke: ball(65, "var(--ink)") }}
      />
      <path
        d="M27.800 9.500A6 6 0 0 1 31 7"
        fill="none"
        stroke-width="1.800"
        stroke-linecap="round"
        style={{ stroke: "var(--surface)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a spring with a ball over it. */
export const bounceMedal: MedalShape = {
  body: (
    <>
      <circle cx="66" cy="14" r="11.500" />
      <rect x="14" y="26" width="68" height="9" rx="4.500" />
      <path d="M20 40L76 45.500V52.500L20 47z" />
      <path d="M20 51.500L76 57V64L20 58.500z" />
      <rect x="14" y="67" width="68" height="9" rx="4.500" />
    </>
  ),
};
