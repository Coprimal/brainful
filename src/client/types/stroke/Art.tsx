import { Cut, type MedalShape } from "../../badges/Medal";
import type { ArtProps } from "../registry.ts";

// The stroke type's signature tile (Home cards, styleguide): a rounded square
// in a soft One Stroke tint; a five-pointed star, half drawn, with the pen on
// its way. Not a real level. Eager (entry.ts), so it imports nothing heavy.

/** The star's points in the order one stroke meets them. */
const STAR = [
  [24, 9.5],
  [33.4, 37],
  [9, 19.5],
  [39, 19.5],
  [14.6, 37],
] as const;
const line = (points: readonly (readonly [number, number])[]) =>
  points.map(([x, y]) => `${x},${y}`).join(" ");

export function StrokeArt({ size = 48 }: ArtProps) {
  const [x, y] = STAR[3];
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
          fill: "color-mix(in oklab, var(--accent-stroke) 15%, var(--surface))",
        }}
      />
      <rect
        x="2.2"
        y="2.2"
        width="43.6"
        height="43.6"
        rx="8.3"
        style={{ fill: "var(--board-cell)" }}
      />
      <g transform="translate(24 24) scale(1.12) translate(-24 -23.25)">
        <polygon
          points={line(STAR)}
          fill="none"
          stroke-width="2.6"
          stroke-linejoin="round"
          style={{ stroke: "var(--board-line-strong)" }}
        />
        <polyline
          points={line(STAR.slice(0, 4))}
          fill="none"
          stroke-width="3.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          style={{ stroke: "var(--accent-stroke)" }}
        />
        {STAR.map(([cx, cy]) => (
          <circle
            key={`${cx},${cy}`}
            cx={cx}
            cy={cy}
            r="2.7"
            style={{ fill: "var(--accent-stroke)" }}
          />
        ))}
        <circle
          cx={x}
          cy={y}
          r="3"
          stroke-width="1.8"
          style={{ fill: "var(--board-cell)", stroke: "var(--sky)" }}
        />
      </g>
    </svg>
  );
}

/** The shape of the type's badges: a pencil, its eraser cut off. */
export const strokeMedal: MedalShape = {
  body: (
    <path d="M59 7.5A6.5 6.5 0 0 1 68.2 7.5L79 18.3A6.5 6.5 0 0 1 79 27.5L47 59.5L16.5 73.2A2.6 2.6 0 0 1 13.1 69.8L27 39.5Z" />
  ),
  mark: <Cut d="M50 10L76.5 36.5" width={3.4} />,
};
