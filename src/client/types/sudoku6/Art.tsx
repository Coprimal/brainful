import { useId } from "preact/hooks";
import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The sudoku6 type's signature tile (Home cards, styleguide): a rounded square
// in a soft Sudoku tint holding a corner of the board: a 2x3 box and the row below it, given digits, a
// player digit in the selected cell and a soft-filled peer cell. Not a real
// level. Eager (entry.ts), so it imports nothing heavy.

/** Smallest size (px) that still draws the digits. */
const MIN_DIGIT_PX = 40;

/** The board's corner: 3 x 3 cells of S units, from (X, X); a box is 2 rows. */
const S = 43.6 / 3;
const X = 2.2;

const cellAt = (c: number, r: number) => ({
  x: X + c * S,
  y: X + r * S,
  width: S,
  height: S,
});

const tint = (pct: number) =>
  `color-mix(in oklab, var(--accent-sudoku6) ${pct}%, var(--surface))`;

export function Sudoku6Art({ size = 48 }: ArtProps) {
  const clip = useId();
  const digits = size >= MIN_DIGIT_PX;
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={clip}>
          <rect x={X} y={X} width={3 * S} height={3 * S} rx="7" />
        </clipPath>
      </defs>
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(14) }} />
      <g clip-path={`url(#${clip})`}>
        <rect
          {...cellAt(0, 0)}
          width={3 * S}
          height={3 * S}
          style={{ fill: "var(--surface)" }}
        />
        <rect {...cellAt(0, 0)} style={{ fill: tint(12) }} />
        <rect {...cellAt(1, 1)} style={{ fill: "var(--board-same)" }} />
        <rect {...cellAt(2, 0)} style={{ fill: tint(12) }} />
        <path
          d={`M${X + S} ${X}v${3 * S}M${X + 2 * S} ${X}v${3 * S}M${X} ${X + S}h${3 * S}`}
          stroke-width="1"
          style={{ stroke: tint(30) }}
        />
        <path
          d={`M${X} ${X + 2 * S}h${3 * S}`}
          stroke-width="1.2"
          style={{ stroke: "var(--navy-600)" }}
        />
      </g>
      <rect
        x={X}
        y={X}
        width={3 * S}
        height={3 * S}
        rx="7"
        fill="none"
        stroke-width="1.2"
        style={{
          stroke: "color-mix(in oklab, var(--navy-600) 16%, var(--surface))",
        }}
      />
      {digits && (
        <g
          text-anchor="middle"
          dominant-baseline="central"
          font-size="10"
          font-weight="700"
          style={{ fill: "var(--board-given)" }}
        >
          <text x={X + S / 2} y={X + S / 2 + 0.4}>
            1
          </text>
          <text x={X + 2.5 * S} y={X + S / 2 + 0.4}>
            6
          </text>
          <text x={X + S / 2} y={X + 2.5 * S + 0.4}>
            5
          </text>
          <text
            x={X + 1.5 * S}
            y={X + 1.5 * S + 0.4}
            font-weight="500"
            style={{ fill: "var(--board-user)" }}
          >
            4
          </text>
        </g>
      )}
    </svg>
  );
}

/** The shape of the type's badges. */
export const sudoku6Medal: MedalShape = {
  body: <rect x="14" y="5" width="68" height="66" rx="10" />,
  mark: (
    <Cut
      d="M57 18C43 21 36 31 36 44C36 52 41 57 48 57C55 57 60 52 60 45C60 38 55 34 49 34C43 34 38 38 36 43"
      width={7.5}
    />
  ),
};
