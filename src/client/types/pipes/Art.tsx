import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The pipes type's signature tile (Home cards, styleguide): a rounded square
// in a soft Pipes tint; water runs from the round source through three tiles
// of a 2 x 2 board, and the fourth still waits, dry. Not a real level. Eager
// (entry.ts), so it imports nothing heavy (no Shapes, no CSS).

/** The board: 2 x 2 cells of S units, from (X, X). */
const S = 17;
const X = 7;

export function PipesArt({ size = 48 }: ArtProps) {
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
          fill: "color-mix(in oklab, var(--accent-pipes) 15%, var(--surface))",
        }}
      />
      <g transform="translate(24 24) scale(1.282) translate(-24 -24)">
        <rect
          x={X}
          y={X}
          width={2 * S}
          height={2 * S}
          rx="5.5"
          style={{ fill: "var(--board-cell)" }}
        />
        <path
          d={`M${X + S} ${X}v${2 * S}M${X} ${X + S}h${2 * S}`}
          stroke-width="0.8"
          style={{ stroke: "var(--board-line)" }}
        />
        <g fill="none" stroke-width="4.6" stroke-linejoin="round">
          <path
            d="M15.5 40.8V32.5H23.6"
            style={{ stroke: "var(--board-line-strong)" }}
          />
          <path
            d="M15.5 15.5H32.5V32.5H24.4"
            style={{ stroke: "var(--accent-pipes)" }}
          />
        </g>
        <circle
          cx="15.5"
          cy="15.5"
          r="5"
          style={{ fill: "var(--board-wall)" }}
        />
        <path
          d="M15.5 12.2C16.7 14.1 17.6 15.3 17.6 16.6A2.1 2.1 0 0 1 13.4 16.6C13.4 15.3 14.3 14.1 15.5 12.2Z"
          style={{ fill: "var(--board-cell)" }}
        />
        <rect
          x={X}
          y={X}
          width={2 * S}
          height={2 * S}
          rx="5.5"
          fill="none"
          stroke-width="0.94"
          style={{
            stroke: "color-mix(in oklab, var(--navy-600) 16%, var(--surface))",
          }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a pipe that branches, with its rims. */
export const pipesMedal: MedalShape = {
  body: (
    <>
      <path d="M20 14H76V46H64V62H32V46H20Z" />
      <rect x="12" y="7" width="13" height="46" rx="4" />
      <rect x="71" y="7" width="13" height="46" rx="4" />
      <rect x="25" y="58" width="46" height="13" rx="4" />
    </>
  ),
};
