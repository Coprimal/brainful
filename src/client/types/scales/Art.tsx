import { Hole, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The scales type's signature tile (Home cards, styleguide): a rounded square
// in a soft Weights tint; a scale that leans to its heavier side. Not a real
// level. Eager (entry.ts), so it imports nothing heavy.

export function ScalesArt({ size = 48 }: ArtProps) {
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
        style={{
          fill: "color-mix(in oklab, var(--accent-scales) 15%, var(--surface))",
        }}
      />
      <path
        d="M24 29L30 41.5H18Z"
        style={{
          fill: "color-mix(in oklab, var(--accent-scales) 45%, var(--surface))",
        }}
      />
      <g
        fill="none"
        stroke-width="2.8"
        stroke-linecap="round"
        style={{ stroke: "var(--accent-scales)" }}
      >
        <path d="M11 26.5L37 33.5" />
        <path d="M5.5 23.5H19.5M28.5 30.5H42.5" />
      </g>
      <path
        d="M31.4 28.6L33 16.5H38L39.6 28.6Z"
        stroke-width="2"
        stroke-linejoin="round"
        style={{ fill: "var(--accent-scales)", stroke: "var(--accent-scales)" }}
      />
      <circle
        cx="35.5"
        cy="13.4"
        r="2.7"
        style={{ fill: "var(--accent-scales)" }}
      />
      <path
        d="M9.3 21.6L10.3 14.5H14.7L15.7 21.6Z"
        stroke-width="2"
        stroke-linejoin="round"
        style={{ fill: "var(--board-cell)", stroke: "var(--board-cell)" }}
      />
      <circle
        cx="12.5"
        cy="11.8"
        r="2.1"
        style={{ fill: "var(--board-cell)" }}
      />
    </svg>
  );
}

/** The shape of the type's badges: a cast weight with a ring to hold it. */
export const scalesMedal: MedalShape = {
  body: (
    <path d="M48 2A16.5 16.5 0 0 1 61.5 28H67A7 7 0 0 1 74 34L82 65A6 6 0 0 1 76 72H20A6 6 0 0 1 14 65L22 34A7 7 0 0 1 29 28H34.5A16.5 16.5 0 0 1 48 2Z" />
  ),
  mark: <Hole d="M48 8.5A9.5 9.5 0 0 1 48 27.5A9.5 9.5 0 0 1 48 8.5Z" />,
};
