import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The latin type's signature tile (Home cards, styleguide): a rounded square
// in a soft More or Less tint; a row of two number cells with a bold sign
// between them, over a second row still to fill. Not a real level. Eager
// (entry.ts), so it imports nothing heavy.

/** Smallest size (px) that still draws the digits. */
const MIN_DIGIT_PX = 40;

/** The board: 2 x 2 cells of S units, from (X, X). */
const S = 17;
const X = 7;

const tint = (pct: number) =>
  `color-mix(in oklab, var(--accent-latin) ${pct}%, var(--surface))`;

/** A sign's chevron around (x, y), turned `turn` degrees from ">". */
const Sign = ({ x, y, turn = 0 }: { x: number; y: number; turn?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <rect
      x="-3"
      y="-4"
      width="6"
      height="8"
      rx="1.8"
      style={{ fill: "var(--surface)" }}
    />
    <path
      d="M-1.4 -2.7L1.6 0L-1.4 2.7"
      fill="none"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      style={{ stroke: "var(--accent-latin)" }}
    />
  </g>
);

export function LatinArt({ size = 48 }: ArtProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(15) }} />
      <g transform="translate(24 24) scale(1.282) translate(-24 -24)">
        <rect
          x={X}
          y={X}
          width={2 * S}
          height={2 * S}
          rx="5.5"
          style={{ fill: "var(--surface)" }}
        />
        <path
          d={`M${X + S} ${X}v${2 * S}M${X} ${X + S}h${2 * S}`}
          stroke-width="1"
          style={{ stroke: tint(32) }}
        />
        <Sign x={X + S} y={X + S / 2} />
        <Sign x={X + 1.5 * S} y={X + S} turn={-90} />
        {size >= MIN_DIGIT_PX && (
          <g
            text-anchor="middle"
            dominant-baseline="central"
            font-size="10"
            font-weight="700"
            style={{ fill: "var(--board-given)" }}
          >
            <text x={X + S / 2 - 0.8} y={X + S / 2 + 0.5}>
              3
            </text>
            <text x={X + 1.5 * S + 0.8} y={X + S / 2 + 0.2}>
              1
            </text>
            <text
              x={X + 1.5 * S + 0.8}
              y={X + 1.5 * S + 1}
              font-weight="500"
              style={{ fill: "var(--board-user)" }}
            >
              2
            </text>
          </g>
        )}
        <rect
          x={X}
          y={X}
          width={2 * S}
          height={2 * S}
          rx="5.5"
          fill="none"
          stroke-width="0.94"
          style={{
            stroke: "color-mix(in oklab, var(--navy-600) 35%, var(--surface))",
          }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: one bold "larger than" sign. */
export const latinMedal: MedalShape = {
  body: <path d="M17 7H45L82 38L45 69H17L41 38Z" stroke-width="6" />,
};
