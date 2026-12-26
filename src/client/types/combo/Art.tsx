import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The combo type's signature tile (Home cards, styleguide): a small room, cut
// open, with a turntable's cross, a crate and a spring in it. Fixed polygons:
// it is eager (entry.ts), so it imports nothing heavy.

const mix = (part: number, color = "--accent-combo") =>
  `color-mix(in oklab, var(${color}) ${part}%, var(--surface))`;
const dark = (part: number, color = "--accent-combo") =>
  `color-mix(in oklab, var(--ink) ${part}%, var(${color}))`;

/** From back to front: the room, the cross, the crate. */
const FACES = [
  ["M24 17L1.5 30L1.5 22L24 9z", mix(62)],
  ["M24 17L46.5 30L46.5 22L24 9z", mix(92)],
  ["M24 17L46.5 30L24 43L1.5 30z", mix(34)],
  ["M1.5 30L24 43L24 46L1.5 33z", dark(8)],
  ["M46.5 30L24 43L24 46L46.5 33z", dark(26)],
  [
    "M17.2 21.5L21.8 24.1L21.8 27.1L17.2 24.5zM17.2 26.7L22.2 29.6L22.2 32.6L17.2 29.7zM26.7 27L31.2 29.6L31.2 32.6L26.7 30z",
    dark(12, "--mint"),
  ],
  [
    "M36.1 21.5L31.6 24.1L31.6 27.1L36.1 24.5zM36.1 26.7L31.2 29.6L31.2 32.6L36.1 29.7zM26.7 27L22.2 29.6L22.2 32.6L26.7 30z",
    dark(30, "--mint"),
  ],
  [
    "M31.2 18.7L36.1 21.5L31.6 24.1L36.1 26.7L31.2 29.6L26.7 27L22.2 29.6L17.2 26.7L21.8 24.1L17.2 21.5L22.2 18.7L26.7 21.3z",
    mix(75, "--mint"),
  ],
  ["M2.6 22.4L9.8 26.5L9.8 34.5L2.6 30.4z", dark(12, "--sun")],
  ["M17 22.4L9.8 26.5L9.8 34.5L17 30.4z", dark(28, "--sun")],
  ["M9.8 18.2L17 22.4L9.8 26.5L2.6 22.4z", "var(--sun)"],
] as const;

export function ComboArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: mix(20) }} />
      {FACES.map(([d, fill]) => (
        <path
          key={d}
          d={d}
          stroke-width="0.4"
          stroke-linejoin="round"
          style={{ fill, stroke: fill }}
        />
      ))}
      <g transform="translate(25.3 38.8)">
        <path
          d="M-4.500 0A4.500 2.200 0 0 0 4.500 0"
          fill="none"
          stroke-width="1.500"
          style={{ stroke: dark(40, "--slate") }}
        />
        <ellipse
          cy="-2.200"
          rx="7.500"
          ry="4.300"
          style={{ fill: dark(40, "--periwinkle") }}
        />
        <ellipse
          cy="-3.700"
          rx="7.500"
          ry="4.300"
          style={{ fill: "var(--periwinkle)" }}
        />
        <path
          d="M-4.600 -2.700L-0.300 -5.100L-1.500 -5.800L4.600 -6.300L3.500 -2.900L2.100 -3.700L-2.300 -1.300z"
          style={{ fill: "var(--ink)" }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a door with its keyhole, on a step. */
export const comboMedal: MedalShape = {
  body: (
    <>
      <path d="M17 66V35A31 31 0 0 1 79 35V66H83V71.500H13V66Z" />
      <Hole d="M69 43.500A4.500 4.500 0 0 1 71.500 51.700L74 61H64L66.500 51.700A4.500 4.500 0 0 1 69 43.500Z" />
    </>
  ),
};
