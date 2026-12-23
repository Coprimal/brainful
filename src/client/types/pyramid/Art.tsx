import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The pyramid type's signature tile (Home cards, styleguide): a rounded square
// in a soft Number Pyramid tint; three blocks piled up, each with its sign.
// Not a real level. Eager (entry.ts), so it imports nothing heavy.

const ACCENT = "var(--accent-pyramid)";
const DEEP = `color-mix(in oklab, ${ACCENT} 45%, var(--ink))`;
/** The corners of the three blocks, 18 by 16, and the sign on each. */
const BLOCKS = [
  { x: 15, y: 7, sign: "M20.2 15H27.8M24 11.2V18.8" },
  { x: 5, y: 25, sign: "M11.3 30.3L16.7 35.7M16.7 30.3L11.3 35.7" },
  { x: 25, y: 25, sign: "M30.2 33H37.8" },
] as const;

export function PyramidArt({ size = 48 }: ArtProps) {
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
        style={{ fill: `color-mix(in oklab, ${ACCENT} 24%, var(--surface))` }}
      />
      {BLOCKS.map(({ x, y, sign }) => (
        <g key={sign}>
          <rect
            x={x}
            y={y}
            width="18"
            height="16"
            rx="3.8"
            style={{ fill: ACCENT }}
          />
          <path
            d={sign}
            stroke-width="2.7"
            stroke-linecap="round"
            style={{ fill: "none", stroke: DEEP }}
          />
        </g>
      ))}
    </svg>
  );
}

/** The shape of the type's badges: a pyramid of blocks in three tiers. */
export const pyramidMedal: MedalShape = {
  body: (
    <path d="M39 5H57A4 4 0 0 1 61 9V24H69A4 4 0 0 1 73 28V48H80A4 4 0 0 1 84 52V68A4 4 0 0 1 80 72H16A4 4 0 0 1 12 68V52A4 4 0 0 1 16 48H23V28A4 4 0 0 1 27 24H35V9A4 4 0 0 1 39 5Z" />
  ),
  mark: <Cut d="M33 24H63M21 48.5H75" width={4} />,
};
