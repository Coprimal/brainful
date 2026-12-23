import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The matrix type's signature tile (Home cards, styleguide): four places, two
// circles and a square, and the empty one. Not a real level. Eager (entry.ts),
// so it imports nothing heavy.

const MATRIX = "var(--accent-matrix)";
const mix = (part: number, into: string) =>
  `color-mix(in oklab, ${MATRIX} ${part}%, var(${into}))`;
const LINE = {
  stroke: mix(80, "--ink"),
  "stroke-width": "1.6",
  "stroke-linejoin": "round",
} as const;

export function MatrixArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect
        width="48"
        height="48"
        rx="10.5"
        style={{ fill: mix(16, "--surface") }}
      />
      <rect
        x="2.2"
        y="2.2"
        width="43.6"
        height="43.6"
        rx="8.3"
        stroke-width="1.2"
        style={{
          fill: "var(--surface)",
          stroke: "color-mix(in oklab, var(--navy-600) 35%, var(--surface))",
        }}
      />
      <path
        d="M24 2.800V45.200M2.800 24H45.200"
        stroke-width="1"
        style={{ fill: "none", stroke: mix(24, "--surface") }}
      />
      <circle
        cx="13.3"
        cy="13.3"
        r="6.8"
        {...LINE}
        style={{ fill: "var(--surface)" }}
      />
      <circle cx="34.7" cy="13.3" r="6.8" {...LINE} style={{ fill: MATRIX }} />
      <rect
        x="7.2"
        y="28.6"
        width="12.2"
        height="12.2"
        rx="0.8"
        {...LINE}
        style={{ fill: "var(--surface)" }}
      />
      <rect
        x="28.1"
        y="28.1"
        width="13.2"
        height="13.2"
        rx="3"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-dasharray="2.6 2.7"
        style={{ fill: mix(12, "--surface"), stroke: mix(60, "--surface") }}
      />
    </svg>
  );
}

/** The shape of the type's badges: an owl. */
export const matrixMedal: MedalShape = {
  body: (
    <path d="M16 5C26 5 33 8 38 10.500C44 9.300 52 9.300 58 10.500C63 8 70 5 80 5C83 14 84 24 83.500 36C83 58 69 72 48 72C27 72 13 58 12.500 36C12 24 13 14 16 5Z" />
  ),
  mark: (
    <>
      <circle cx="28.500" cy="21.500" r="7.500" />
      <circle cx="67.500" cy="21.500" r="7.500" />
      <path d="M48 31.500L53.500 37L48 44.500L42.500 37Z" />
    </>
  ),
};
