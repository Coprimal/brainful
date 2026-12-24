import { useId } from "preact/hooks";
import type { MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The blocks type's signature tile (Home cards, styleguide): a rounded square
// in a soft Blocks tint holding a 4x4 board cut into five tinted rectangles,
// each with its size on a small disc. Not a real level. Eager (entry.ts), so
// it imports nothing heavy.

/** Smallest size (px) that still draws the numbers. */
const MIN_NUMBER_PX = 32;

/** The board: 4 x 4 cells of S units, from (X, X). */
const S = 10.9;
const X = 2.2;
const N = 4;

/** The blocks: [x, y, w, h] in cells, a region tint, and the number's cell. */
const BLOCKS = [
  { r: [0, 0, 2, 2], tint: 4, at: [0, 1] },
  { r: [2, 0, 2, 1], tint: 2, at: [3, 0] },
  { r: [2, 1, 1, 3], tint: 3, at: [2, 2] },
  { r: [3, 1, 1, 3], tint: 1, at: [3, 3] },
  { r: [0, 2, 2, 2], tint: 9, at: [1, 3] },
] as const;

const tint = (pct: number) =>
  `color-mix(in oklab, var(--accent-blocks) ${pct}%, var(--surface))`;

export function BlocksArt({ size = 48 }: ArtProps) {
  const clip = useId();
  const lines = Array.from({ length: N - 1 }, (_, i) => X + (i + 1) * S)
    .map((p) => `M${p} ${X}v${N * S}M${X} ${p}h${N * S}`)
    .join("");
  const edges = BLOCKS.map(
    ({ r: [x, y, w, h] }) =>
      `M${X + x * S} ${X + y * S}h${w * S}v${h * S}h${-w * S}z`,
  ).join("");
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
          <rect x={X} y={X} width={N * S} height={N * S} rx="7" />
        </clipPath>
      </defs>
      <rect width="48" height="48" rx="10.5" style={{ fill: tint(16) }} />
      <g clip-path={`url(#${clip})`}>
        <rect
          x={X}
          y={X}
          width={N * S}
          height={N * S}
          style={{ fill: "var(--board-cell)" }}
        />
        {BLOCKS.map(({ r: [x, y, w, h], tint: k }) => (
          <rect
            key={`${x},${y}`}
            x={X + x * S}
            y={X + y * S}
            width={w * S}
            height={h * S}
            style={{ fill: `var(--board-region-${k})` }}
          />
        ))}
        <path
          d={lines}
          stroke-width="0.5"
          style={{ stroke: "var(--board-line)" }}
        />
        <path
          d={edges}
          fill="none"
          stroke-width="1"
          stroke-linejoin="round"
          style={{ stroke: "var(--navy-600)" }}
        />
      </g>
      <rect
        x={X}
        y={X}
        width={N * S}
        height={N * S}
        rx="7"
        fill="none"
        stroke-width="1.2"
        style={{
          stroke: "color-mix(in oklab, var(--navy-600) 16%, var(--surface))",
        }}
      />
      {size >= MIN_NUMBER_PX &&
        BLOCKS.map(({ r: [, , w, h], at: [cx, cy] }) => (
          <g
            key={`${cx},${cy}`}
            transform={`translate(${X + (cx + 0.5) * S} ${X + (cy + 0.5) * S})`}
          >
            <circle
              r={3.7}
              stroke-width="0.5"
              style={{
                fill: "var(--board-cell)",
                stroke: "var(--board-clue-ink)",
              }}
            />
            <text
              y={0.2}
              text-anchor="middle"
              dominant-baseline="central"
              font-size="5.4"
              font-weight="700"
              style={{ fill: "var(--board-clue-ink)" }}
            >
              {w * h}
            </text>
          </g>
        ))}
    </svg>
  );
}

/** The shape of the type's badges. */
export const blocksMedal: MedalShape = {
  body: <path d="M30 6H66V40.5H84V70H12V40.5H30Z" stroke-width="6" />,
};
