import { useId } from "preact/hooks";
import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The sudoku6 type's signature tile (Home cards, styleguide): a rounded square
// in a soft Sudoku tint holding one 2x3 box of the game, a given digit, a
// player digit in the selected cell and a soft-filled peer cell. Not a real
// level. Eager (entry.ts), so it imports nothing heavy.

/** Smallest size (px) that still draws the digits. */
const MIN_DIGIT_PX = 40;

/** The box: 3 columns x 2 rows of S-unit cells, from (X, Y). */
const S = 11;
const X = 7.5;
const Y = 13;

const cellAt = (c: number, r: number) => ({
  x: X + c * S,
  y: Y + r * S,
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
          <rect x={X} y={Y} width={3 * S} height={2 * S} rx="3.5" />
        </clipPath>
      </defs>
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(14) }} />
      <g clip-path={`url(#${clip})`}>
        <rect
          {...cellAt(0, 0)}
          width={3 * S}
          height={2 * S}
          style={{ fill: "var(--surface)" }}
        />
        <rect {...cellAt(0, 0)} style={{ fill: tint(12) }} />
        <rect {...cellAt(1, 1)} style={{ fill: "var(--board-same)" }} />
        <rect {...cellAt(2, 0)} style={{ fill: tint(12) }} />
        <path
          d={`M${X + S} ${Y}v${2 * S}M${X + 2 * S} ${Y}v${2 * S}M${X} ${Y + S}h${3 * S}`}
          stroke-width="1"
          style={{ stroke: tint(30) }}
        />
      </g>
      <rect
        x={X}
        y={Y}
        width={3 * S}
        height={2 * S}
        rx="3.5"
        fill="none"
        stroke-width="1.8"
        style={{ stroke: "var(--navy-600)" }}
      />
      {digits && (
        <g
          text-anchor="middle"
          dominant-baseline="central"
          font-size="7.5"
          font-weight="700"
          style={{ fill: "var(--board-given)" }}
        >
          <text x={X + S / 2} y={Y + S / 2 + 0.4}>
            1
          </text>
          <text x={X + 2.5 * S} y={Y + S / 2 + 0.4}>
            6
          </text>
          <text
            x={X + 1.5 * S}
            y={Y + 1.5 * S + 0.4}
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
