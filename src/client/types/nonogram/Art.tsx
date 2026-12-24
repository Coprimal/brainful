import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The nonogram type's signature tile (Home cards, styleguide): a rounded
// square in a soft Pixel tint holding a small grid with a pixel heart drawn
// in it. Not a real level. Static (no animation). Eager (entry.ts), so it
// imports nothing heavy.

/** Smallest size (px) that still draws the grid lines. */
const MIN_DETAIL_PX = 40;

/** The heart, row by row (`#` filled). */
const HEART = [
  ".........",
  "..##.##..",
  ".#######.",
  ".#######.",
  ".#######.",
  "..#####..",
  "...###...",
  "....#....",
  ".........",
];
const COLS = 9;
const ROWS = HEART.length;

/** The grid: cells of S units, from (X, Y). */
const S = 43.6 / COLS;
const X = (48 - COLS * S) / 2;
const Y = (48 - ROWS * S) / 2;

const tint = (pct: number) =>
  `color-mix(in oklab, var(--accent-nonogram) ${pct}%, var(--surface))`;

export function NonogramArt({ size = 48 }: ArtProps) {
  const detail = size >= MIN_DETAIL_PX;
  const lines = [
    ...Array.from(
      { length: COLS - 1 },
      (_, i) => `M${X + (i + 1) * S} ${Y}v${ROWS * S}`,
    ),
    ...Array.from(
      { length: ROWS - 1 },
      (_, i) => `M${X} ${Y + (i + 1) * S}h${COLS * S}`,
    ),
  ].join("");
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(16) }} />
      <rect
        x={X}
        y={Y}
        width={COLS * S}
        height={ROWS * S}
        rx="7"
        style={{ fill: "var(--board-cell)" }}
      />
      {detail && (
        <path
          d={lines}
          stroke-width="0.4"
          style={{ stroke: "var(--board-line)" }}
        />
      )}
      {HEART.flatMap((row, r) =>
        [...row].map((ch, c) =>
          ch === "#" ? (
            <rect
              key={`${c},${r}`}
              x={X + c * S + 0.4}
              y={Y + r * S + 0.4}
              width={S - 0.8}
              height={S - 0.8}
              rx="0.5"
              style={{
                fill: "color-mix(in oklab, var(--accent-nonogram) 80%, var(--board-ink))",
              }}
            />
          ) : null,
        ),
      )}
      <rect
        x={X}
        y={Y}
        width={COLS * S}
        height={ROWS * S}
        rx="7"
        fill="none"
        stroke-width="1.2"
        style={{
          stroke: "color-mix(in oklab, var(--navy-600) 16%, var(--surface))",
        }}
      />
    </svg>
  );
}

/** The shape of the type's badges. */
export const nonogramMedal: MedalShape = {
  body: (
    <path
      d="M21 6H43V17H54V6H76V17H87V38H76V50H65V61H54V72H43V61H32V50H21V38H10V17H21Z"
      stroke-width="1"
    />
  ),
};
